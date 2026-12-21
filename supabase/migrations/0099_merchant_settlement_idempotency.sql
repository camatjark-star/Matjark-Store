begin;

-- Earlier versions allowed these trailing arguments to be omitted. PostgreSQL
-- does not let CREATE OR REPLACE remove those defaults from an existing function.
drop function if exists public.create_merchant_settlement(uuid, numeric, text, text, uuid);
create or replace function public.create_merchant_settlement(
  p_vendor_id uuid,
  p_amount numeric,
  p_method text,
  p_notes text,
  p_idempotency_key uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance numeric(12,2);
  v_reserved numeric(12,2);
  v_id uuid;
  v_owner uuid;
  existing public.merchant_settlements%rowtype;
begin
  if not public.has_staff_permission('settlements.manage') then
    raise exception 'Settlement permission required' using errcode = '42501';
  end if;
  if p_idempotency_key is null then
    raise exception 'A settlement operation key is required' using errcode = '22023';
  end if;
  if p_vendor_id is null or p_amount is null or p_amount <= 0
     or p_method is null or p_method not in ('bank_transfer','instapay','vodafone_cash','cash','other') then
    raise exception 'Invalid settlement details' using errcode = '22023';
  end if;

  p_amount := round(p_amount, 2);
  perform pg_advisory_xact_lock(hashtextextended('merchant-settlement:' || p_idempotency_key::text, 0));

  select * into existing
  from public.merchant_settlements
  where idempotency_key = p_idempotency_key;
  if found then
    if existing.vendor_id is distinct from p_vendor_id
       or existing.amount is distinct from p_amount
       or existing.method is distinct from p_method
       or existing.notes is distinct from left(p_notes, 500) then
      raise exception 'Settlement key was reused with different details' using errcode = '22023';
    end if;
    return existing.id;
  end if;

  select owner_id into v_owner
  from public.vendors
  where id = p_vendor_id and status = 'approved'::public.approval_status
  for update;
  if not found then raise exception 'Approved merchant not found' using errcode = 'P0002'; end if;

  select coalesce(sum(net_amount * exchange_rate_to_base), 0) into v_balance
  from public.merchant_ledger_entries
  where vendor_id = p_vendor_id;
  select coalesce(sum(amount), 0) into v_reserved
  from public.merchant_settlements
  where vendor_id = p_vendor_id and status = 'pending';
  if p_amount > v_balance - v_reserved then
    raise exception 'Settlement exceeds available balance' using errcode = '22023';
  end if;

  insert into public.merchant_settlements(vendor_id, amount, method, notes, created_by, idempotency_key)
  values (p_vendor_id, p_amount, p_method, left(p_notes, 500), auth.uid(), p_idempotency_key)
  returning id into v_id;

  insert into public.notifications(user_id, title, body, data)
  values (
    v_owner,
    jsonb_build_object('ar', 'تسوية قيد الإعداد', 'en', 'Settlement being prepared'),
    jsonb_build_object('ar', 'بدأت الإدارة إعداد تسوية مالية لمتجرك.', 'en', 'The administration started preparing a settlement for your store.'),
    jsonb_build_object('href', '/merchant/finances', 'settlement_id', v_id)
  );
  return v_id;
end;
$$;

revoke all on function public.create_merchant_settlement(uuid, numeric, text, text, uuid) from public, anon;
grant execute on function public.create_merchant_settlement(uuid, numeric, text, text, uuid) to authenticated;

drop function if exists public.post_merchant_finance_correction(uuid, numeric, text, uuid, uuid);
create or replace function public.post_merchant_finance_correction(
  p_vendor_id uuid,
  p_amount numeric,
  p_notes text,
  p_reversal_of uuid,
  p_idempotency_key uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_balance numeric(12,2);
  v_reserved numeric(12,2);
  original public.merchant_ledger_entries%rowtype;
  v_kind text := 'adjustment';
  v_key text;
begin
  if not public.has_staff_permission('settlements.manage') then
    raise exception 'Settlement permission required' using errcode = '42501';
  end if;
  if p_vendor_id is null or p_amount = 0 or p_amount is null
     or length(btrim(coalesce(p_notes, ''))) < 5 then
    raise exception 'A non-zero amount and audit note are required' using errcode = '22023';
  end if;
  if p_idempotency_key is null then
    raise exception 'An idempotency key is required' using errcode = '22023';
  end if;

  p_amount := round(p_amount, 2);
  v_key := 'correction:' || p_idempotency_key::text;
  perform pg_advisory_xact_lock(hashtextextended(v_key, 0));

  select id, vendor_id, entry_type, net_amount, reversal_of, notes
    into v_id, original.vendor_id, original.entry_type, original.net_amount, original.reversal_of, original.notes
  from public.merchant_ledger_entries
  where idempotency_key = v_key;
  if found then
    if original.vendor_id is distinct from p_vendor_id
       or (p_reversal_of is not null and original.reversal_of is distinct from p_reversal_of)
       or (p_reversal_of is null and original.net_amount is distinct from p_amount)
       or original.notes is distinct from left(btrim(p_notes), 500) then
      raise exception 'Idempotency key was reused with different correction details' using errcode = '22023';
    end if;
    return v_id;
  end if;

  perform 1 from public.vendors where id = p_vendor_id for update;
  if not found then raise exception 'Merchant not found' using errcode = 'P0002'; end if;
  if p_reversal_of is not null then
    select * into original
    from public.merchant_ledger_entries
    where id = p_reversal_of and vendor_id = p_vendor_id
    for update;
    if not found then raise exception 'Original ledger entry not found' using errcode = 'P0002'; end if;
    if exists (select 1 from public.merchant_ledger_entries where reversal_of = p_reversal_of) then
      raise exception 'Entry already reversed' using errcode = '23505';
    end if;
    p_amount := -original.net_amount;
    v_kind := 'reversal';
  end if;

  select coalesce(sum(net_amount * exchange_rate_to_base), 0) into v_balance
  from public.merchant_ledger_entries where vendor_id = p_vendor_id;
  select coalesce(sum(amount), 0) into v_reserved
  from public.merchant_settlements where vendor_id = p_vendor_id and status = 'pending';
  if v_balance + p_amount < v_reserved then
    raise exception 'Correction would overdraw reserved merchant balance' using errcode = '22023';
  end if;

  insert into public.merchant_ledger_entries(
    vendor_id, entry_type, net_amount, currency, reference, notes, reversal_of, created_by, effective_at, idempotency_key
  ) values (
    p_vendor_id, v_kind, round(p_amount, 2), 'EGP',
    case when v_kind = 'reversal' then 'REV-' || p_reversal_of::text else 'ADJ-' || p_idempotency_key::text end,
    left(btrim(p_notes), 500), p_reversal_of, auth.uid(), now(), v_key
  ) returning id into v_id;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'merchant_ledger_correction', 'merchant_ledger_entry', v_id,
    jsonb_build_object('vendor_id', p_vendor_id, 'amount', p_amount, 'reversal_of', p_reversal_of, 'notes', left(p_notes, 500)));
  return v_id;
end;
$$;

revoke all on function public.post_merchant_finance_correction(uuid, numeric, text, uuid, uuid) from public, anon;
grant execute on function public.post_merchant_finance_correction(uuid, numeric, text, uuid, uuid) to authenticated;

notify pgrst, 'reload schema';

commit;

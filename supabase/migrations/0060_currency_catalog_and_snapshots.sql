create table if not exists public.currencies (
  code text primary key check(code ~ '^[A-Z]{3}$'),
  name_ar text not null check(length(btrim(name_ar)) between 2 and 80),
  name_en text not null check(length(btrim(name_en)) between 2 and 80),
  symbol text not null check(length(btrim(symbol)) between 1 and 12),
  decimal_places smallint not null default 2 check(decimal_places between 0 and 4),
  rate_to_base numeric(20,8),
  is_active boolean not null default false,
  is_default boolean not null default false,
  is_base boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(rate_to_base is null or rate_to_base>0),
  check(not is_active or rate_to_base is not null),
  check(not is_base or (code='EGP' and rate_to_base=1))
);
create unique index if not exists currencies_one_default_idx on public.currencies(is_default) where is_default;
create unique index if not exists currencies_one_base_idx on public.currencies(is_base) where is_base;
create table if not exists public.currency_rate_history (
  id uuid primary key default gen_random_uuid(),
  currency_code text not null references public.currencies(code) on delete restrict,
  rate_to_base numeric(20,8) not null check(rate_to_base>0),
  previous_rate_to_base numeric(20,8),
  note text not null default 'Initial rate',
  changed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists currency_rate_history_currency_time_idx on public.currency_rate_history(currency_code,created_at desc);
-- Preserve old currency codes without inventing missing historical exchange rates.
with existing_codes as (
  select currency as code from public.payments union
  select currency as code from public.wallets union
  select currency as code from public.merchant_ledger_entries union
  select currency as code from public.merchant_settlements
)
insert into public.currencies(code,name_ar,name_en,symbol,decimal_places,rate_to_base,is_active,is_default,is_base)
select code,code,code,code,2,null,false,false,false from existing_codes where code ~ '^[A-Z]{3}$'
on conflict(code) do nothing;
insert into public.currencies(code,name_ar,name_en,symbol,decimal_places,rate_to_base,is_active,is_default,is_base)
values('EGP','جنيه مصري','Egyptian pound','ج.م',2,1,true,true,true)
on conflict(code) do update set name_ar=excluded.name_ar,name_en=excluded.name_en,symbol=excluded.symbol,decimal_places=2,rate_to_base=1,is_active=true,is_default=true,is_base=true,updated_at=now();
update public.currencies set is_default=false where code<>'EGP' and is_default;
alter table public.products add column if not exists currency text not null default 'EGP';
alter table public.product_variants add column if not exists currency text not null default 'EGP';
alter table public.orders add column if not exists currency text not null default 'EGP';
alter table public.orders add column if not exists exchange_rate_to_base numeric(20,8) not null default 1;
alter table public.order_items add column if not exists currency text not null default 'EGP';
alter table public.order_items add column if not exists exchange_rate_to_base numeric(20,8) not null default 1;
alter table public.payments alter column currency set default 'EGP';
alter table public.payments add column if not exists exchange_rate_to_base numeric(20,8);
alter table public.invoices add column if not exists currency text not null default 'EGP';
alter table public.invoices add column if not exists exchange_rate_to_base numeric(20,8) not null default 1;
alter table public.merchant_ledger_entries add column if not exists exchange_rate_to_base numeric(20,8);
alter table public.merchant_settlements add column if not exists exchange_rate_to_base numeric(20,8);
alter table public.coupons add column if not exists currency text not null default 'EGP';
alter table public.delivery_zones add column if not exists currency text not null default 'EGP';
alter table public.wallets alter column currency set default 'EGP';
alter table public.wallets add column if not exists exchange_rate_to_base numeric(20,8);
alter table public.wallet_transactions add column if not exists currency text;
alter table public.wallet_transactions add column if not exists exchange_rate_to_base numeric(20,8);
update public.wallet_transactions wt set currency=w.currency from public.wallets w where wt.wallet_id=w.id and wt.currency is null;
update public.wallet_transactions set currency='EGP' where currency is null;
alter table public.wallet_transactions alter column currency set default 'EGP';
update public.payments p set exchange_rate_to_base=c.rate_to_base from public.currencies c where c.code=p.currency and p.exchange_rate_to_base is null;
update public.merchant_ledger_entries e set exchange_rate_to_base=c.rate_to_base from public.currencies c where c.code=e.currency and e.exchange_rate_to_base is null;
update public.merchant_settlements s set exchange_rate_to_base=c.rate_to_base from public.currencies c where c.code=s.currency and s.exchange_rate_to_base is null;
update public.wallets w set exchange_rate_to_base=c.rate_to_base from public.currencies c where c.code=w.currency and w.exchange_rate_to_base is null;
update public.wallet_transactions wt set exchange_rate_to_base=c.rate_to_base from public.currencies c where c.code=wt.currency and wt.exchange_rate_to_base is null;
do $$
declare item record;
begin
  for item in select * from (values
    ('products','currency','products_currency_fk'),('product_variants','currency','product_variants_currency_fk'),
    ('orders','currency','orders_currency_fk'),('order_items','currency','order_items_currency_fk'),
    ('payments','currency','payments_currency_fk'),('invoices','currency','invoices_currency_fk'),
    ('merchant_ledger_entries','currency','merchant_ledger_currency_fk'),('merchant_settlements','currency','merchant_settlements_currency_fk'),
    ('coupons','currency','coupons_currency_fk'),('delivery_zones','currency','delivery_zones_currency_fk'),
    ('wallets','currency','wallets_currency_fk'),('wallet_transactions','currency','wallet_transactions_currency_fk')
  ) as fk(table_name,column_name,constraint_name)
  loop
    if not exists(select 1 from pg_constraint where conname=item.constraint_name and conrelid=format('public.%I',item.table_name)::regclass) then
      execute format('alter table public.%I add constraint %I foreign key (%I) references public.currencies(code) on delete restrict',item.table_name,item.constraint_name,item.column_name);
    end if;
  end loop;
end;
$$;
alter table public.currencies enable row level security;
alter table public.currency_rate_history enable row level security;
revoke all on public.currencies,public.currency_rate_history from anon,authenticated;
grant select on public.currencies to anon,authenticated;
grant select on public.currency_rate_history to authenticated;
drop policy if exists currencies_active_read on public.currencies;
create policy currencies_active_read on public.currencies for select to anon,authenticated using(is_active or is_default or is_base or public.has_staff_permission('system.manage'));
drop policy if exists currency_rate_history_admin_read on public.currency_rate_history;
create policy currency_rate_history_admin_read on public.currency_rate_history for select to authenticated using(public.has_staff_permission('system.manage'));
create or replace function public.admin_save_currency(
  p_code text,p_name_ar text,p_name_en text,p_symbol text,p_decimal_places smallint,
  p_rate_to_base numeric,p_is_active boolean,p_make_default boolean,p_note text default null
) returns void language plpgsql security definer set search_path='' as $$
declare v_old_rate numeric(20,8); v_actor uuid:=auth.uid(); v_is_new boolean;
begin
  if v_actor is null or not public.has_staff_permission('system.manage') then raise exception 'Currency management permission required' using errcode='42501'; end if;
  p_code:=upper(btrim(coalesce(p_code,'')));
  if p_code !~ '^[A-Z]{3}$' or length(btrim(coalesce(p_name_ar,''))) not between 2 and 80 or length(btrim(coalesce(p_name_en,''))) not between 2 and 80
     or length(btrim(coalesce(p_symbol,''))) not between 1 and 12 or p_decimal_places not between 0 and 4 or p_rate_to_base is null or p_rate_to_base<=0 then
    raise exception 'Invalid currency details' using errcode='22023';
  end if;
  if p_code='EGP' and (p_rate_to_base<>1 or not coalesce(p_is_active,false)) then raise exception 'EGP is the active base currency at rate 1' using errcode='22023'; end if;
  if p_make_default and not coalesce(p_is_active,false) then raise exception 'The default currency must be active' using errcode='22023'; end if;
  select rate_to_base into v_old_rate from public.currencies where code=p_code for update;
  v_is_new:=not found;
  if p_make_default then update public.currencies set is_default=false,updated_at=now() where is_default and code<>p_code; end if;
  insert into public.currencies(code,name_ar,name_en,symbol,decimal_places,rate_to_base,is_active,is_default,is_base,updated_at)
  values(p_code,btrim(p_name_ar),btrim(p_name_en),btrim(p_symbol),p_decimal_places,p_rate_to_base,p_is_active,
    p_make_default or coalesce((select is_default from public.currencies where code=p_code),false),p_code='EGP',now())
  on conflict(code) do update set name_ar=excluded.name_ar,name_en=excluded.name_en,symbol=excluded.symbol,decimal_places=excluded.decimal_places,
    rate_to_base=excluded.rate_to_base,is_active=excluded.is_active,is_default=excluded.is_default,is_base=excluded.is_base,updated_at=now();
  if v_is_new or v_old_rate is distinct from p_rate_to_base then
    insert into public.currency_rate_history(currency_code,rate_to_base,previous_rate_to_base,note,changed_by)
    values(p_code,p_rate_to_base,v_old_rate,left(coalesce(nullif(btrim(p_note),''),'Initial exchange rate'),300),v_actor);
  end if;
  if p_make_default then
    insert into public.app_settings(key,value,updated_by,updated_at) values('general.currency',to_jsonb(p_code),v_actor,now())
    on conflict(key) do update set value=excluded.value,updated_by=excluded.updated_by,updated_at=now();
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,metadata)
  values(v_actor,case when v_is_new then 'currency_created' else 'currency_updated' end,'currency',jsonb_build_object('code',p_code,'rate_to_base',p_rate_to_base,'is_active',p_is_active,'is_default',p_make_default));
end;
$$;
revoke all on function public.admin_save_currency(text,text,text,text,smallint,numeric,boolean,boolean,text) from public,anon;
grant execute on function public.admin_save_currency(text,text,text,text,smallint,numeric,boolean,boolean,text) to authenticated;
create or replace function public.guard_currency_delete() returns trigger language plpgsql set search_path='' as $$
begin
  if old.is_default or old.is_base then raise exception 'Default and base currencies cannot be deleted; deactivate a non-base currency instead' using errcode='23514'; end if;
  return old;
end;
$$;
drop trigger if exists currencies_protect_base_delete on public.currencies;
create trigger currencies_protect_base_delete before delete on public.currencies for each row execute function public.guard_currency_delete();
create or replace function public.snapshot_financial_currency() returns trigger language plpgsql set search_path='' as $$
declare v_code text; v_rate numeric(20,8); v_active boolean;
begin
  v_code:=upper(coalesce(to_jsonb(new)->>'currency','EGP'));
  select rate_to_base,is_active into v_rate,v_active from public.currencies where code=v_code;
  if not found or not v_active or v_rate is null then raise exception 'Currency is not active for financial transactions' using errcode='22023'; end if;
  if v_code<>'EGP' then raise exception 'Financial checkout and merchant settlement currently use the EGP accounting base' using errcode='22023'; end if;
  if (to_jsonb(new)->>'exchange_rate_to_base') is null or (to_jsonb(new)->>'exchange_rate_to_base')::numeric<>v_rate then
    new:=jsonb_populate_record(new,jsonb_build_object('exchange_rate_to_base',v_rate));
  end if;
  if tg_table_name='payments' then
    if not exists(select 1 from public.orders o where o.id=new.order_id and o.currency=v_code) then raise exception 'Payment and order currencies must match' using errcode='22023'; end if;
  elsif tg_table_name='order_items' then
    if not exists(select 1 from public.orders o where o.id=new.order_id and o.currency=v_code) then raise exception 'Order items must use the order currency' using errcode='22023'; end if;
  elsif tg_table_name='merchant_settlements' then
    if new.currency<>'EGP' then raise exception 'Merchant settlements must use the accounting base currency' using errcode='22023'; end if;
  end if;
  return new;
end;
$$;
drop trigger if exists orders_currency_snapshot on public.orders;
create trigger orders_currency_snapshot before insert on public.orders for each row execute function public.snapshot_financial_currency();
drop trigger if exists order_items_currency_snapshot on public.order_items;
create trigger order_items_currency_snapshot before insert on public.order_items for each row execute function public.snapshot_financial_currency();
drop trigger if exists payments_currency_snapshot on public.payments;
create trigger payments_currency_snapshot before insert on public.payments for each row execute function public.snapshot_financial_currency();
drop trigger if exists invoices_currency_snapshot on public.invoices;
create trigger invoices_currency_snapshot before insert on public.invoices for each row execute function public.snapshot_financial_currency();
drop trigger if exists merchant_ledger_currency_snapshot on public.merchant_ledger_entries;
create trigger merchant_ledger_currency_snapshot before insert on public.merchant_ledger_entries for each row execute function public.snapshot_financial_currency();
drop trigger if exists merchant_settlements_currency_snapshot on public.merchant_settlements;
create trigger merchant_settlements_currency_snapshot before insert on public.merchant_settlements for each row execute function public.snapshot_financial_currency();
drop trigger if exists wallet_transactions_currency_snapshot on public.wallet_transactions;
create trigger wallet_transactions_currency_snapshot before insert on public.wallet_transactions for each row execute function public.snapshot_financial_currency();
insert into public.currency_rate_history(currency_code,rate_to_base,note)
select 'EGP',1,'Initial EGP base rate'
where not exists(select 1 from public.currency_rate_history where currency_code='EGP');

-- Append-only merchant finance ledger, commission rules, settlements, and support inbox.
create table if not exists public.commission_rules (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid references public.vendors(id) on delete restrict,
  category_id uuid references public.categories(id) on delete restrict,
  rate_percent numeric(7,4) not null check (rate_percent between 0 and 100),
  fixed_fee numeric(12,2) not null default 0 check (fixed_fee >= 0),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at),
  check (vendor_id is not null or category_id is not null)
);
create index if not exists commission_rules_active_scope_idx on public.commission_rules(vendor_id,category_id,is_active,starts_at desc);
alter table public.commission_rules enable row level security;
revoke all on public.commission_rules from anon, authenticated;
grant select,insert,update on public.commission_rules to authenticated;
create policy commission_rules_admin_read on public.commission_rules for select to authenticated using (public.has_staff_permission('commissions.manage'));
create policy commission_rules_owner_write on public.commission_rules for all to authenticated using (public.has_staff_permission('commissions.manage')) with check (public.has_staff_permission('commissions.manage'));

create table if not exists public.merchant_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete restrict,
  order_id uuid references public.orders(id) on delete restrict,
  settlement_id uuid,
  entry_type text not null check (entry_type in ('order_accrual','commission','adjustment','reversal','payout')),
  gross_amount numeric(12,2) not null default 0,
  commission_amount numeric(12,2) not null default 0,
  fee_amount numeric(12,2) not null default 0,
  net_amount numeric(12,2) not null,
  currency text not null default 'EGP',
  commission_rate numeric(7,4) not null default 0,
  reference text,
  notes text,
  reversal_of uuid references public.merchant_ledger_entries(id) on delete restrict,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(order_id,entry_type),
  check (gross_amount >= 0 and commission_amount >= 0 and fee_amount >= 0),
  check ((entry_type <> 'reversal') or reversal_of is not null)
);
create index if not exists merchant_ledger_vendor_created_idx on public.merchant_ledger_entries(vendor_id,created_at desc);
create index if not exists merchant_ledger_order_idx on public.merchant_ledger_entries(order_id);
create unique index if not exists merchant_ledger_single_reversal_idx on public.merchant_ledger_entries(reversal_of) where reversal_of is not null;
alter table public.merchant_ledger_entries enable row level security;
revoke all on public.merchant_ledger_entries from anon, authenticated;
grant select on public.merchant_ledger_entries to authenticated;
create policy merchant_ledger_read on public.merchant_ledger_entries for select to authenticated using (public.is_admin() or public.has_staff_permission('settlements.manage') or public.owns_vendor(vendor_id));

create table if not exists public.merchant_settlements (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'EGP',
  status text not null default 'pending' check (status in ('pending','paid','rejected')),
  method text not null check (method in ('bank_transfer','instapay','vodafone_cash','cash','other')),
  transfer_reference text,
  proof_path text,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  confirmed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);
create index if not exists merchant_settlements_vendor_created_idx on public.merchant_settlements(vendor_id,created_at desc);
alter table public.merchant_settlements enable row level security;
revoke all on public.merchant_settlements from anon, authenticated;
grant select on public.merchant_settlements to authenticated;
create policy merchant_settlements_read on public.merchant_settlements for select to authenticated using (public.has_staff_permission('settlements.manage') or public.owns_vendor(vendor_id));
alter table public.merchant_ledger_entries add constraint merchant_ledger_settlement_fk foreign key(settlement_id) references public.merchant_settlements(id) on delete restrict;

create or replace function public.get_merchant_finance_summary(p_vendor_id uuid)
returns table(gross_sales numeric,commission_total numeric,fees_total numeric,paid_out numeric,reserved numeric,balance numeric,available numeric)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.owns_vendor(p_vendor_id) then raise exception 'Merchant scope required' using errcode='42501'; end if;
 return query select coalesce(sum(l.gross_amount),0),coalesce(sum(l.commission_amount),0),coalesce(sum(l.fee_amount),0),
  coalesce(-sum(l.net_amount) filter(where l.entry_type='payout'),0),
  coalesce((select sum(s.amount) from public.merchant_settlements s where s.vendor_id=p_vendor_id and s.status='pending'),0),
  coalesce(sum(l.net_amount),0),
  coalesce(sum(l.net_amount),0)-coalesce((select sum(s.amount) from public.merchant_settlements s where s.vendor_id=p_vendor_id and s.status='pending'),0)
 from public.merchant_ledger_entries l where l.vendor_id=p_vendor_id;
end $$;
revoke all on function public.get_merchant_finance_summary(uuid) from public,anon;
grant execute on function public.get_merchant_finance_summary(uuid) to authenticated;

create or replace function public.get_admin_merchant_finance_balances()
returns table(vendor_id uuid,balance numeric,reserved numeric,available numeric)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.has_staff_permission('settlements.manage') then raise exception 'Settlement permission required' using errcode='42501'; end if;
 return query select v.id,coalesce(l.balance,0),coalesce(s.reserved,0),coalesce(l.balance,0)-coalesce(s.reserved,0)
 from public.vendors v
 left join (select e.vendor_id,sum(e.net_amount) balance from public.merchant_ledger_entries e group by e.vendor_id) l on l.vendor_id=v.id
 left join (select x.vendor_id,sum(x.amount) reserved from public.merchant_settlements x where x.status='pending' group by x.vendor_id) s on s.vendor_id=v.id
 where v.status='approved'::public.approval_status order by v.business_name;
end $$;
revoke all on function public.get_admin_merchant_finance_balances() from public,anon;
grant execute on function public.get_admin_merchant_finance_balances() to authenticated;

create or replace function public.prevent_finance_mutation()
returns trigger language plpgsql security definer set search_path='' as $$
begin raise exception 'Financial records are append-only' using errcode='42501'; end;
$$;
revoke all on function public.prevent_finance_mutation() from public,anon,authenticated;
drop trigger if exists merchant_ledger_immutable on public.merchant_ledger_entries;
create trigger merchant_ledger_immutable before update or delete on public.merchant_ledger_entries for each row execute function public.prevent_finance_mutation();
drop trigger if exists paid_settlement_immutable on public.merchant_settlements;
create trigger paid_settlement_immutable before delete on public.merchant_settlements for each row execute function public.prevent_finance_mutation();

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_number text not null unique default ('SUP-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
  requester_id uuid not null references public.profiles(id) on delete restrict,
  requester_role text not null check (requester_role in ('customer','vendor')),
  vendor_id uuid references public.vendors(id) on delete restrict,
  order_id uuid references public.orders(id) on delete restrict,
  subject text not null check (length(subject) between 3 and 160),
  category text not null check (category in ('orders','products','account','payments','settlements','shipping','other')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  status text not null default 'new' check (status in ('new','open','in_progress','waiting_customer','resolved','closed')),
  assigned_to uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((requester_role='vendor' and vendor_id is not null) or requester_role='customer')
);
create index if not exists support_tickets_status_created_idx on public.support_tickets(status,created_at desc);
create index if not exists support_tickets_requester_idx on public.support_tickets(requester_id,created_at desc);
create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete restrict,
  author_id uuid not null references public.profiles(id) on delete restrict,
  body text not null check (length(btrim(body)) between 1 and 5000),
  is_internal boolean not null default false,
  attachment_path text,
  created_at timestamptz not null default now()
);
create index if not exists support_messages_ticket_created_idx on public.support_messages(ticket_id,created_at);
create table if not exists public.order_status_history (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete restrict,
 old_status text, new_status text not null, actor_id uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now()
);
create index if not exists order_status_history_order_created_idx on public.order_status_history(order_id,created_at);
alter table public.order_status_history enable row level security;
revoke all on public.order_status_history from anon,authenticated;
grant select on public.order_status_history to authenticated;
create policy order_status_history_related_read on public.order_status_history for select to authenticated using (
 public.has_staff_permission('orders.manage') or exists(select 1 from public.orders o where o.id=order_id and (o.customer_id=auth.uid() or public.owns_vendor(o.vendor_id)))
);
alter table public.support_tickets enable row level security;
alter table public.support_messages enable row level security;
revoke all on public.support_tickets,public.support_messages from anon,authenticated;
grant select,insert,update on public.support_tickets to authenticated;
grant select,insert on public.support_messages to authenticated;
revoke insert,update on public.support_tickets from authenticated;
revoke insert on public.support_messages from authenticated;
create policy support_ticket_participant_read on public.support_tickets for select to authenticated using (
 requester_id=auth.uid() or public.is_admin() or (vendor_id is not null and public.owns_vendor(vendor_id))
);
create policy support_ticket_customer_create on public.support_tickets for insert to authenticated with check (
 requester_id=auth.uid() and assigned_to is null and status='new' and priority='normal' and
 ((requester_role='customer' and vendor_id is null and (order_id is null or exists(select 1 from public.orders o where o.id=order_id and o.customer_id=auth.uid()))) or
 (requester_role='vendor' and vendor_id is not null and public.owns_vendor(vendor_id) and (order_id is null or exists(select 1 from public.orders o where o.id=order_id and o.vendor_id=vendor_id))))
);
create policy support_ticket_admin_update on public.support_tickets for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy support_message_participant_read on public.support_messages for select to authenticated using (
 (not is_internal and exists(select 1 from public.support_tickets t where t.id=ticket_id and (t.requester_id=auth.uid() or (t.vendor_id is not null and public.owns_vendor(t.vendor_id))))) or public.is_admin()
);
create policy support_message_participant_insert on public.support_messages for insert to authenticated with check (
 author_id=auth.uid() and not is_internal and exists(select 1 from public.support_tickets t where t.id=ticket_id and t.status not in ('resolved','closed') and (t.requester_id=auth.uid() or (t.vendor_id is not null and public.owns_vendor(t.vendor_id))))
);
create policy support_message_admin_insert on public.support_messages for insert to authenticated with check (author_id=auth.uid() and public.is_admin());

create or replace function public.create_support_ticket(p_requester_role text,p_vendor_id uuid,p_order_id uuid,p_subject text,p_category text,p_body text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_role public.user_role;
begin
 select p.role into v_role from public.profiles p where p.id=auth.uid() and p.is_active;
 if not found then raise exception 'Active account required' using errcode='42501'; end if;
 if length(btrim(coalesce(p_subject,''))) not between 3 and 160 or length(btrim(coalesce(p_body,''))) not between 1 and 5000 then raise exception 'Ticket subject and message are required' using errcode='22023'; end if;
 if p_category not in ('orders','products','account','payments','settlements','shipping','other') then raise exception 'Invalid ticket category' using errcode='22023'; end if;
 if p_requester_role='vendor' then
  if v_role<>'vendor'::public.user_role or p_vendor_id is null or not public.owns_vendor(p_vendor_id) then raise exception 'Merchant ownership required' using errcode='42501'; end if;
  if p_order_id is not null and not exists(select 1 from public.orders o where o.id=p_order_id and o.vendor_id=p_vendor_id) then raise exception 'Order is outside the merchant scope' using errcode='42501'; end if;
 elsif p_requester_role='customer' then
  if v_role<>'customer'::public.user_role or p_vendor_id is not null then raise exception 'Customer account required' using errcode='42501'; end if;
  if p_order_id is not null and not exists(select 1 from public.orders o where o.id=p_order_id and o.customer_id=auth.uid()) then raise exception 'Order is outside the customer scope' using errcode='42501'; end if;
 else raise exception 'Invalid requester role' using errcode='22023'; end if;
 insert into public.support_tickets(requester_id,requester_role,vendor_id,order_id,subject,category) values(auth.uid(),p_requester_role,p_vendor_id,p_order_id,btrim(p_subject),p_category) returning id into v_id;
 insert into public.support_messages(ticket_id,author_id,body) values(v_id,auth.uid(),btrim(p_body));
 return v_id;
end $$;

create or replace function public.admin_support_reply(p_ticket_id uuid,p_body text,p_internal boolean,p_status text,p_priority text,p_assigned_to uuid default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare t public.support_tickets%rowtype;
begin
 if not public.has_staff_permission('support.manage') then raise exception 'Support permission required' using errcode='42501'; end if;
 if length(btrim(coalesce(p_body,''))) not between 1 and 5000 or p_status not in ('new','open','in_progress','waiting_customer','resolved','closed') or p_priority not in ('low','normal','high','urgent') then raise exception 'Invalid support update' using errcode='22023'; end if;
 if p_assigned_to is not null and not exists(select 1 from public.profiles p where p.id=p_assigned_to and p.role in ('admin','super_admin') and p.is_active) then raise exception 'Assignee must be an active staff member' using errcode='22023'; end if;
 select * into t from public.support_tickets where id=p_ticket_id for update;
 if not found then raise exception 'Ticket not found' using errcode='P0002'; end if;
 insert into public.support_messages(ticket_id,author_id,body,is_internal) values(t.id,auth.uid(),btrim(p_body),coalesce(p_internal,false));
 update public.support_tickets set status=p_status,priority=p_priority,assigned_to=p_assigned_to,updated_at=now() where id=t.id;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(auth.uid(),'support_ticket_updated','support_ticket',t.id,jsonb_build_object('status',p_status,'priority',p_priority,'internal',coalesce(p_internal,false),'assigned_to',p_assigned_to));
 return true;
end $$;
create or replace function public.reply_support_ticket(p_ticket_id uuid,p_body text)
returns boolean language plpgsql security definer set search_path='' as $$
declare t public.support_tickets%rowtype; v_role public.user_role;
begin
 select p.role into v_role from public.profiles p where p.id=auth.uid() and p.is_active;
 if not found or v_role not in ('customer'::public.user_role,'vendor'::public.user_role) then raise exception 'Active customer or merchant account required' using errcode='42501'; end if;
 if length(btrim(coalesce(p_body,''))) not between 1 and 5000 then raise exception 'Reply is required' using errcode='22023'; end if;
 select * into t from public.support_tickets where id=p_ticket_id and status not in ('resolved','closed')
  and (requester_id=auth.uid() or (v_role='vendor'::public.user_role and vendor_id is not null and public.owns_vendor(vendor_id))) for update;
 if not found then raise exception 'Open participant ticket not found' using errcode='P0002'; end if;
 insert into public.support_messages(ticket_id,author_id,body) values(t.id,auth.uid(),btrim(p_body));
 update public.support_tickets set updated_at=now() where id=t.id;
 return true;
end $$;
create or replace function public.get_support_assignees()
returns table(id uuid,full_name text) language sql stable security definer set search_path='' as $$
 select p.id,p.full_name from public.profiles p where p.role in ('admin','super_admin') and p.is_active and public.has_staff_permission('support.manage') order by p.full_name nulls last;
$$;
revoke all on function public.create_support_ticket(text,uuid,uuid,text,text,text) from public,anon;
revoke all on function public.admin_support_reply(uuid,text,boolean,text,text,uuid) from public,anon;
revoke all on function public.reply_support_ticket(uuid,text) from public,anon;
revoke all on function public.get_support_assignees() from public,anon;
grant execute on function public.create_support_ticket(text,uuid,uuid,text,text,text) to authenticated;
grant execute on function public.admin_support_reply(uuid,text,boolean,text,text,uuid) to authenticated;
grant execute on function public.reply_support_ticket(uuid,text) to authenticated;
grant execute on function public.get_support_assignees() to authenticated;

create or replace function public.accrue_merchant_order()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_rate numeric(7,4):=0; v_fixed numeric(12,2):=0; v_currency text:='EGP'; v_basis numeric(12,2); v_commission numeric(12,2); v_category uuid;
begin
 if new.status='delivered' and old.status is distinct from new.status then
   select v.category_id into v_category from public.vendors v where v.id=new.vendor_id;
   select r.rate_percent,r.fixed_fee into v_rate,v_fixed from public.commission_rules r
    where r.is_active and (r.vendor_id is null or r.vendor_id=new.vendor_id) and (r.category_id is null or r.category_id=v_category)
      and r.starts_at<=now() and (r.ends_at is null or r.ends_at>now())
    order by (r.vendor_id is not null)::int desc,(r.category_id is not null)::int desc,r.starts_at desc limit 1;
   if not found then
     v_fixed:=0;
     select coalesce((s.value #>> '{}')::numeric,0) into v_rate from public.app_settings s where s.key='commissions.platform_rate';
     v_rate:=coalesce(v_rate,0);
   end if;
   v_basis:=greatest(0,new.subtotal-new.discount_amount);
   v_commission:=least(v_basis,round(v_basis*v_rate/100+v_fixed,2));
   insert into public.merchant_ledger_entries(vendor_id,order_id,entry_type,gross_amount,commission_amount,net_amount,currency,commission_rate,reference,notes)
   values(new.vendor_id,new.id,'order_accrual',v_basis,v_commission,v_basis-v_commission,v_currency,v_rate,new.order_number,'Accrued on delivery')
   on conflict(order_id,entry_type) do nothing;
 end if;
 return new;
end $$;

revoke all on function public.accrue_merchant_order() from public,anon,authenticated;
drop trigger if exists accrue_merchant_order on public.orders;
create trigger accrue_merchant_order after update of status on public.orders for each row execute function public.accrue_merchant_order();

create or replace function public.create_merchant_settlement(p_vendor_id uuid,p_amount numeric,p_method text,p_notes text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_balance numeric(12,2); v_reserved numeric(12,2); v_id uuid; v_owner uuid;
begin
 if not public.has_staff_permission('settlements.manage') then raise exception 'Settlement permission required' using errcode='42501'; end if;
 if p_amount is null or p_amount<=0 or p_method not in ('bank_transfer','instapay','vodafone_cash','cash','other') then raise exception 'Invalid settlement details' using errcode='22023'; end if;
 p_amount:=round(p_amount,2);
 select owner_id into v_owner from public.vendors where id=p_vendor_id and status='approved'::public.approval_status for update;
 if not found then raise exception 'Approved merchant not found' using errcode='P0002'; end if;
 select coalesce(sum(net_amount),0) into v_balance from public.merchant_ledger_entries where vendor_id=p_vendor_id;
 select coalesce(sum(amount),0) into v_reserved from public.merchant_settlements where vendor_id=p_vendor_id and status='pending';
 if p_amount>v_balance-v_reserved then raise exception 'Settlement exceeds available balance' using errcode='22023'; end if;
 insert into public.merchant_settlements(vendor_id,amount,method,notes,created_by) values(p_vendor_id,round(p_amount,2),p_method,left(p_notes,500),auth.uid()) returning id into v_id;
 insert into public.notifications(user_id,title,body,data) values(v_owner,jsonb_build_object('ar','تسوية قيد الإعداد','en','Settlement being prepared'),jsonb_build_object('ar','بدأت الإدارة إعداد تسوية مالية لمتجرك.','en','The administration started preparing a settlement for your store.'),jsonb_build_object('href','/merchant/finances','settlement_id',v_id));
 return v_id;
end $$;

create or replace function public.confirm_merchant_settlement(p_settlement_id uuid,p_reference text,p_proof_path text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare s public.merchant_settlements%rowtype; v_balance numeric(12,2); v_reserved numeric(12,2);
begin
 if not public.has_staff_permission('settlements.manage') then raise exception 'Settlement permission required' using errcode='42501'; end if;
 if length(btrim(coalesce(p_reference,'')))<3 then raise exception 'Transfer reference is required' using errcode='22023'; end if;
 select * into s from public.merchant_settlements where id=p_settlement_id and status='pending' for update;
 if not found then raise exception 'Pending settlement not found' using errcode='P0002'; end if;
 perform 1 from public.vendors where id=s.vendor_id for update;
 select coalesce(sum(net_amount),0) into v_balance from public.merchant_ledger_entries where vendor_id=s.vendor_id;
 select coalesce(sum(amount),0) into v_reserved from public.merchant_settlements where vendor_id=s.vendor_id and status='pending' and id<>s.id;
 if s.amount>v_balance-v_reserved then raise exception 'Insufficient available balance' using errcode='22023'; end if;
 insert into public.merchant_ledger_entries(vendor_id,settlement_id,entry_type,net_amount,currency,reference,notes,created_by)
 values(s.vendor_id,s.id,'payout',-s.amount,s.currency,left(btrim(p_reference),160),left(coalesce(s.notes,'Merchant settlement'),500),auth.uid());
 update public.merchant_settlements set status='paid',transfer_reference=left(btrim(p_reference),160),proof_path=nullif(left(p_proof_path,500),''),confirmed_by=auth.uid(),confirmed_at=now() where id=s.id;
 insert into public.notifications(user_id,title,body,data) select v.owner_id,jsonb_build_object('ar','تم تسجيل تسوية','en','Settlement recorded'),jsonb_build_object('ar','تم تسجيل تحويل تسوية لمتجرك.','en','A settlement transfer was recorded for your store.'),jsonb_build_object('href','/merchant/finances','settlement_id',s.id) from public.vendors v where v.id=s.vendor_id;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(auth.uid(),'merchant_settlement_confirmed','merchant_settlement',s.id,jsonb_build_object('vendor_id',s.vendor_id,'amount',s.amount,'reference',left(btrim(p_reference),160)));
 return true;
end $$;
create or replace function public.reject_merchant_settlement(p_settlement_id uuid,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare s public.merchant_settlements%rowtype;
begin
 if not public.has_staff_permission('settlements.manage') then raise exception 'Settlement permission required' using errcode='42501'; end if;
 if length(btrim(coalesce(p_reason,'')))<5 then raise exception 'Rejection reason is required' using errcode='22023'; end if;
 select * into s from public.merchant_settlements where id=p_settlement_id and status='pending' for update;
 if not found then raise exception 'Pending settlement not found' using errcode='P0002'; end if;
 update public.merchant_settlements set status='rejected',notes=left(concat_ws(E'\n',notes,'Rejection: '||btrim(p_reason)),500),confirmed_by=auth.uid(),confirmed_at=now() where id=s.id;
 insert into public.notifications(user_id,title,body,data) select v.owner_id,jsonb_build_object('ar','تم رفض التسوية','en','Settlement rejected'),jsonb_build_object('ar','سبب الرفض: '||left(btrim(p_reason),300),'en','Reason: '||left(btrim(p_reason),300)),jsonb_build_object('href','/merchant/finances','settlement_id',s.id) from public.vendors v where v.id=s.vendor_id;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(auth.uid(),'merchant_settlement_rejected','merchant_settlement',s.id,jsonb_build_object('vendor_id',s.vendor_id,'amount',s.amount,'reason',left(btrim(p_reason),500)));
 return true;
end $$;
revoke all on function public.create_merchant_settlement(uuid,numeric,text,text) from public,anon;
revoke all on function public.confirm_merchant_settlement(uuid,text,text) from public,anon;
revoke all on function public.reject_merchant_settlement(uuid,text) from public,anon;
grant execute on function public.create_merchant_settlement(uuid,numeric,text,text) to authenticated;
grant execute on function public.confirm_merchant_settlement(uuid,text,text) to authenticated;
grant execute on function public.reject_merchant_settlement(uuid,text) to authenticated;

create or replace function public.post_merchant_finance_correction(p_vendor_id uuid,p_amount numeric,p_notes text,p_reversal_of uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_balance numeric(12,2); v_reserved numeric(12,2); original public.merchant_ledger_entries%rowtype; v_kind text;
begin
 if not public.has_staff_permission('settlements.manage') then raise exception 'Settlement permission required' using errcode='42501'; end if;
 if p_vendor_id is null or p_amount=0 or p_amount is null or length(btrim(coalesce(p_notes,'')))<5 then raise exception 'A non-zero amount and audit note are required' using errcode='22023'; end if;
 p_amount:=round(p_amount,2);
 perform 1 from public.vendors where id=p_vendor_id for update;
 if not found then raise exception 'Merchant not found' using errcode='P0002'; end if;
 v_kind:='adjustment';
 if p_reversal_of is not null then
   select * into original from public.merchant_ledger_entries where id=p_reversal_of and vendor_id=p_vendor_id for update;
   if not found then raise exception 'Original ledger entry not found' using errcode='P0002'; end if;
   if exists(select 1 from public.merchant_ledger_entries where reversal_of=p_reversal_of) then raise exception 'Entry already reversed' using errcode='23505'; end if;
   p_amount:=-original.net_amount; v_kind:='reversal';
 end if;
 select coalesce(sum(net_amount),0) into v_balance from public.merchant_ledger_entries where vendor_id=p_vendor_id;
 select coalesce(sum(amount),0) into v_reserved from public.merchant_settlements where vendor_id=p_vendor_id and status='pending';
 if v_balance+p_amount<v_reserved then raise exception 'Correction would overdraw reserved merchant balance' using errcode='22023'; end if;
 insert into public.merchant_ledger_entries(vendor_id,entry_type,net_amount,currency,reference,notes,reversal_of,created_by)
 values(p_vendor_id,v_kind,round(p_amount,2),'EGP',case when v_kind='reversal' then 'REV-'||p_reversal_of::text else 'ADJ-'||gen_random_uuid()::text end,left(btrim(p_notes),500),p_reversal_of,auth.uid()) returning id into v_id;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(auth.uid(),'merchant_ledger_correction','merchant_ledger_entry',v_id,jsonb_build_object('vendor_id',p_vendor_id,'amount',p_amount,'reversal_of',p_reversal_of,'notes',left(p_notes,500)));
 return v_id;
end $$;
revoke all on function public.post_merchant_finance_correction(uuid,numeric,text,uuid) from public,anon;
grant execute on function public.post_merchant_finance_correction(uuid,numeric,text,uuid) to authenticated;

create or replace function public.has_staff_permission(p_permission text)
returns boolean language sql stable security definer set search_path='' as $$
 select case when public.current_app_role()='super_admin'::public.user_role then true
 when public.current_app_role()<>'admin'::public.user_role then false
 when p_permission not in ('catalog.manage','orders.manage','customers.manage','inventory.manage','marketing.manage','shipping.manage','reports.view','stores.manage','dashboard.view','payments.manage','notifications.manage','activity.read','system.manage','support.manage','commissions.manage','settlements.manage') then false
 when not coalesce((select p.staff_permissions_enforced from public.profiles p where p.id=auth.uid()),false) then true
 else exists(select 1 from public.staff_permission_grants g where g.profile_id=auth.uid() and g.permission_key=p_permission) end;
$$;
alter table public.staff_permission_grants drop constraint if exists staff_permission_grants_permission_key_check;
alter table public.staff_permission_grants add constraint staff_permission_grants_permission_key_check check(permission_key in ('catalog.manage','orders.manage','customers.manage','inventory.manage','marketing.manage','shipping.manage','reports.view','payments.manage','stores.manage','support.manage','commissions.manage','settlements.manage'));
create or replace function public.set_staff_permissions(p_profile_id uuid,p_full_access boolean,p_permission_keys text[] default array[]::text[])
returns boolean language plpgsql security definer set search_path='' as $$
declare v_keys text[]:=coalesce(p_permission_keys,array[]::text[]);
begin
 if public.current_app_role()<>'super_admin'::public.user_role then raise exception 'Only the application owner can manage staff permissions' using errcode='42501'; end if;
 if p_profile_id is null or p_profile_id=auth.uid() then raise exception 'Invalid staff account' using errcode='22023'; end if;
 if exists(select 1 from unnest(v_keys) x where x not in ('catalog.manage','orders.manage','customers.manage','inventory.manage','marketing.manage','shipping.manage','reports.view','payments.manage','stores.manage','support.manage','commissions.manage','settlements.manage')) then raise exception 'Unsupported staff permission' using errcode='22023'; end if;
 if p_full_access and cardinality(v_keys)>0 then raise exception 'Full access cannot include scoped permission values' using errcode='22023'; end if;
 if exists(select 1 from unnest(v_keys) x group by x having count(*)>1) then raise exception 'Duplicate staff permissions are not allowed' using errcode='22023'; end if;
 perform 1 from public.profiles where id=p_profile_id and role='admin'::public.user_role for update;
 if not found then raise exception 'Staff account not found' using errcode='P0002'; end if;
 delete from public.staff_permission_grants where profile_id=p_profile_id;
 update public.profiles set staff_permissions_enforced=not p_full_access,updated_at=now() where id=p_profile_id;
 if not p_full_access and cardinality(v_keys)>0 then insert into public.staff_permission_grants(profile_id,permission_key,granted_by) select p_profile_id,x,auth.uid() from unnest(v_keys) x; end if;
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(auth.uid(),'staff_permissions_updated','profile',p_profile_id,jsonb_build_object('full_access',p_full_access,'permissions',v_keys));
 return true;
end $$;
drop policy if exists commission_rules_admin_read on public.commission_rules;
create policy commission_rules_admin_read on public.commission_rules for select to authenticated using (public.has_staff_permission('commissions.manage'));
grant update(status,priority,assigned_to,updated_at) on public.support_tickets to authenticated;
create policy merchant_settlement_owner_manage on public.merchant_settlements for all to authenticated using (public.has_staff_permission('settlements.manage')) with check (public.has_staff_permission('settlements.manage'));

drop policy if exists support_ticket_participant_read on public.support_tickets;
create policy support_ticket_participant_read on public.support_tickets for select to authenticated using (
 requester_id=auth.uid() or public.has_staff_permission('support.manage') or (vendor_id is not null and public.owns_vendor(vendor_id))
);
drop policy if exists support_ticket_admin_update on public.support_tickets;
create policy support_ticket_admin_update on public.support_tickets for update to authenticated using (public.has_staff_permission('support.manage')) with check (public.has_staff_permission('support.manage'));
drop policy if exists support_message_participant_read on public.support_messages;
create policy support_message_participant_read on public.support_messages for select to authenticated using (
 (not is_internal and exists(select 1 from public.support_tickets t where t.id=ticket_id and (t.requester_id=auth.uid() or (t.vendor_id is not null and public.owns_vendor(t.vendor_id))))) or public.has_staff_permission('support.manage')
);
drop policy if exists support_message_admin_insert on public.support_messages;
create policy support_message_admin_insert on public.support_messages for insert to authenticated with check (author_id=auth.uid() and public.has_staff_permission('support.manage'));

create or replace function public.record_order_status_history()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.status is distinct from new.status then
  insert into public.order_status_history(order_id,old_status,new_status,actor_id) values(new.id,old.status::text,new.status::text,auth.uid());
 end if;
 return new;
end $$;
revoke all on function public.record_order_status_history() from public,anon,authenticated;
drop trigger if exists record_order_status_history on public.orders;
create trigger record_order_status_history after update of status on public.orders for each row execute function public.record_order_status_history();

create or replace function public.notify_support_activity()
returns trigger language plpgsql security definer set search_path='' as $$
declare t public.support_tickets%rowtype;
begin
 select * into t from public.support_tickets where id=new.ticket_id;
 if new.is_internal then return new; end if;
 if new.author_id=t.requester_id then
  insert into public.notifications(user_id,title,body,data)
   select p.id,jsonb_build_object('ar','تذكرة دعم جديدة','en','New support ticket'),jsonb_build_object('ar',t.ticket_number||' · '||t.subject,'en',t.ticket_number||' · '||t.subject),jsonb_build_object('href','/admin/support','ticket_id',t.id)
   from public.profiles p where p.role in ('admin','super_admin') and p.is_active;
 else
  insert into public.notifications(user_id,title,body,data) values(t.requester_id,jsonb_build_object('ar','رد جديد من الدعم','en','New support reply'),jsonb_build_object('ar','تم الرد على التذكرة '||t.ticket_number,'en','Support replied to '||t.ticket_number),jsonb_build_object('href','/account/support','ticket_id',t.id));
 end if;
 return new;
end $$;
revoke all on function public.notify_support_activity() from public,anon,authenticated;
drop trigger if exists notify_support_activity on public.support_messages;
create trigger notify_support_activity after insert on public.support_messages for each row execute function public.notify_support_activity();

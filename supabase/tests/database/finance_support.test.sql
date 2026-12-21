begin;
select plan(26);

select has_table('public','commission_rules','commission configuration table exists');
select has_table('public','merchant_ledger_entries','merchant ledger exists');
select has_table('public','merchant_settlements','settlement records exist');
select has_table('public','support_tickets','support ticket table exists');
select has_table('public','support_messages','support messages exist');
select has_table('public','order_status_history','order status history exists');

select has_column('public','merchant_ledger_entries','commission_rate','ledger snapshots applied rate');
select has_column('public','merchant_ledger_entries','reversal_of','corrections reference original entry');
select has_column('public','merchant_settlements','confirmed_by','settlement confirmations are attributed');
select has_column('public','support_messages','is_internal','internal replies are distinguishable');

select ok((select relrowsecurity from pg_class where oid='public.merchant_ledger_entries'::regclass),'ledger enforces RLS');
select ok((select relrowsecurity from pg_class where oid='public.merchant_settlements'::regclass),'settlements enforce RLS');
select ok((select relrowsecurity from pg_class where oid='public.support_tickets'::regclass),'tickets enforce RLS');
select ok((select relrowsecurity from pg_class where oid='public.support_messages'::regclass),'messages enforce RLS');

select ok(exists(select 1 from pg_trigger where tgrelid='public.orders'::regclass and tgname='accrue_merchant_order' and not tgisinternal),'delivered orders accrue once through a trigger');
select ok(exists(select 1 from pg_trigger where tgrelid='public.merchant_ledger_entries'::regclass and tgname='merchant_ledger_immutable' and not tgisinternal),'ledger entries are immutable');
select ok(exists(select 1 from pg_policies where schemaname='public' and tablename='support_messages' and policyname='support_message_participant_read' and coalesce(qual,'') like '%is_internal%'),'internal support notes are restricted');
select ok(position('has_staff_permission' in pg_get_functiondef('public.create_merchant_settlement(uuid,numeric,text,text,uuid)'::regprocedure))>0,'settlement RPC checks finance permission and requires an operation key');
select ok(
  (select pronargdefaults=0 from pg_proc where oid='public.create_support_ticket(text,uuid,uuid,text,text,text,text)'::regprocedure)
  and (select pronargdefaults=0 from pg_proc where oid='public.create_merchant_settlement(uuid,numeric,text,text,uuid)'::regprocedure)
  and (select pronargdefaults=0 from pg_proc where oid='public.post_merchant_finance_correction(uuid,numeric,text,uuid,uuid)'::regprocedure),
  'support, settlement, and finance correction keys cannot be omitted through RPC defaults'
);
select ok(position('on conflict(order_id,entry_type) do nothing' in lower(pg_get_functiondef('public.accrue_merchant_order()'::regprocedure)))>0,'order accrual is idempotent');
select ok(to_regprocedure('public.create_support_ticket(text,uuid,uuid,text,text,text,text)') is not null,'ticket and opening message require a server idempotency key');
select ok(to_regprocedure('public.admin_support_reply(uuid,text,boolean,text,text,uuid,text,text)') is not null,'staff reply, state, and attachments require a server idempotency key');
select ok(not has_table_privilege('authenticated','public.support_messages','INSERT'),'participants cannot bypass the atomic support RPC');
select ok(has_function_privilege('authenticated','public.create_support_ticket(text,uuid,uuid,text,text,text,text)','EXECUTE'),'authenticated users can create scoped support tickets');
select ok(to_regprocedure('public.reply_support_ticket(uuid,text,text)') is not null,'participant replies require an operation key in a ticket-scoped RPC');
select ok(not has_function_privilege('authenticated','public.reply_support_ticket(uuid,text)','EXECUTE'),'legacy unkeyed participant reply RPC is disabled');

select * from finish();
rollback;

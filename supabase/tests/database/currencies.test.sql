begin;
select plan(13);

select is((select rate_to_base from public.currencies where code='EGP'),1::numeric,'EGP is fixed at the base rate');
select ok((select is_active and is_default and is_base from public.currencies where code='EGP'),'EGP remains active, default, and base');
select ok(not (select is_active or is_default or is_base from public.currencies where code='USD'),'legacy USD wallet currency is retained without an invented rate');
select is((select count(*)::int from public.currencies where is_default),1,'only one default currency is configured');
select is((select count(*)::int from public.currency_rate_history where currency_code='EGP'),1,'initial base rate is recorded once');
select ok((select bool_and(exchange_rate_to_base=1) from public.merchant_ledger_entries where currency='EGP'),'append-only historical EGP ledger entries receive the known base snapshot');
select ok((select bool_and(exchange_rate_to_base is null) from public.wallets where currency='USD'),'legacy USD wallets keep unknown exchange rate snapshots null');
select ok(exists(select 1 from pg_policies where schemaname='public' and tablename='currencies' and policyname='currencies_active_read' and coalesce(qual,'') like '%is_active%'),'currency reads expose active codes and protected staff access');
select ok(exists(select 1 from pg_policies where schemaname='public' and tablename='currency_rate_history' and policyname='currency_rate_history_admin_read' and coalesce(qual,'') like '%system.manage%'),'rate history is restricted to currency managers');
select ok(not has_table_privilege('authenticated','public.currencies','insert') and not has_table_privilege('authenticated','public.currency_rate_history','insert'),'clients cannot write currency catalog or rate history directly');
select ok(position('system.manage' in (select pg_get_constraintdef(oid) from pg_constraint where conname='staff_permission_grants_permission_key_check'))>0 and position('system.manage' in pg_get_functiondef('public.set_staff_permissions(uuid,boolean,text[])'::regprocedure))>0,'platform owner can grant scoped currency-management access');
select throws_ok($$select public.admin_save_currency('USD'::text,'دولار'::text,'US dollar'::text,'$'::text,2::smallint,50::numeric,true,false,'test'::text)$$,'42501',null,'currency RPC rejects callers without staff permission');
select throws_ok($$delete from public.currencies where code='EGP'$$,'23514',null,'base currency cannot be deleted');

select * from finish();
rollback;

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const database = new PGlite();
const migration = await readFile(
  new URL("../../supabase/diagnostics/proposed-not-active/control/0159_global_cod_deposit_rpc.sql", import.meta.url),
  "utf8",
);

await database.exec(`
  create role anon;
  create role authenticated;
  create table public.app_settings(key text primary key,value jsonb);
  create table public.orders(
    id uuid primary key,
    parent_order_id uuid,
    fulfillment_type text
  );
  create table public.parent_orders(
    id uuid primary key,
    order_number text,
    total_amount numeric
  );
  insert into public.app_settings(key,value)
  values
    ('global_shipping.cod_deposit.payment_method','"instapay"'),
    ('global_shipping.cod_deposit.rate_percent','50'),
    ('payments.instapay.enabled','true'),
    ('payments.vodafone_cash.enabled','true');
  create or replace function public.create_parent_order_with_options(
    p_address_id uuid,p_notes text,p_payment_method text,p_idempotency_key text
  )
  returns table(parent_order_id uuid,order_number text,total_amount numeric)
  language plpgsql
  as $$
  declare v_parent_id uuid:=gen_random_uuid();
  begin
    insert into public.parent_orders(id,order_number,total_amount)
    values(v_parent_id,'MJK-TEST',4342);
    insert into public.orders(id,parent_order_id,fulfillment_type)
    values(gen_random_uuid(),v_parent_id,'global');
    return query
    select v_parent_id,'MJK-TEST',4342::numeric;
  end;
  $$;
`);

await database.exec(migration);

const valid = await database.query(`
  select *
  from public.create_parent_order_with_global_cod_deposit(
    '00000000-0000-0000-0000-000000000091',
    'test',
    'checkout-key',
    'instapay'
  )
`);
assert.equal(valid.rows.length, 1);
assert.equal(valid.rows[0].order_number, "MJK-TEST");
assert.equal(Number(valid.rows[0].total_amount), 4342);

await assert.rejects(
  database.query(`
    select *
    from public.create_parent_order_with_global_cod_deposit(
      '00000000-0000-0000-0000-000000000091',
      'test',
      'checkout-key',
      'vodafone_cash'
    )
  `),
  (error) => /approved platform policy|23514/.test(String(error)),
);

const acl = await database.query(`
  select
    has_function_privilege('anon','public.create_parent_order_with_global_cod_deposit(uuid,text,text,text)','execute') as anon_execute,
    has_function_privilege('authenticated','public.create_parent_order_with_global_cod_deposit(uuid,text,text,text)','execute') as authenticated_execute
`);
assert.equal(acl.rows[0].anon_execute, false);
assert.equal(acl.rows[0].authenticated_execute, true);

console.log("0159 PGlite execution: passed (COD deposit RPC, configured method validation, global order requirement, ACL)");
await database.close();

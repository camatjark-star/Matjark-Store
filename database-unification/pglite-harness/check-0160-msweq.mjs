import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const database = new PGlite();
const migration = await readFile(
  new URL("../../Matjark-Control/supabase/diagnostics/proposed-not-active/0160_msweq_webhook_integration.sql", import.meta.url),
  "utf8",
);

await database.exec(`
  create role anon;
  create role authenticated;
  create role service_role;
  create table public.local_dropship_providers(
    id text primary key,
    integration_status text,
    public_status_message text,
    capabilities jsonb,
    updated_at timestamptz
  );
  insert into public.local_dropship_providers(id,integration_status,public_status_message,capabilities)
  values ('msweq','access_required','قديم','[]');
`);

await database.exec(migration);

const result = await database.query(`
  select
    integration_status,
    capabilities,
    (select to_regclass('public.local_dropship_webhook_events')) is not null as webhook_table_exists,
    has_table_privilege('service_role','public.local_dropship_webhook_events','select') as service_select,
    has_table_privilege('anon','public.local_dropship_webhook_events','select') as anon_select
  from public.local_dropship_providers
  where id='msweq'
`);
assert.equal(result.rows[0].integration_status, "access_required");
assert.equal(result.rows[0].webhook_table_exists, true);
assert.equal(result.rows[0].service_select, true);
assert.equal(result.rows[0].anon_select, false);
assert.equal(Array.isArray(result.rows[0].capabilities), true);

console.log("0160 PGlite execution: passed (Msweq provider metadata, webhook event table, RLS grants)");
await database.close();

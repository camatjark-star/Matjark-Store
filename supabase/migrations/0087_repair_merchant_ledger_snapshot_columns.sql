-- Repair deployments where 0083's RPCs exist but its ledger snapshot columns do not.
alter table public.merchant_ledger_entries
  add column if not exists idempotency_key text,
  add column if not exists payment_method public.payment_method,
  add column if not exists collection_party text,
  add column if not exists refund_party text,
  add column if not exists commission_basis numeric(12,2) not null default 0,
  add column if not exists order_value numeric(12,2) not null default 0,
  add column if not exists tax_amount numeric(12,2) not null default 0,
  add column if not exists delivery_amount numeric(12,2) not null default 0,
  add column if not exists service_fee_amount numeric(12,2) not null default 0,
  add column if not exists component_policy jsonb not null default '{}'::jsonb;

select pg_notify('pgrst','reload schema');

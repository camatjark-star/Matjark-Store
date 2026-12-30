begin;

-- AliExpress integration state. Apply only to an isolated/test database first.
create table if not exists public.global_supplier_accounts (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null references public.global_dropship_providers(id) on delete cascade,
  external_account_id text,
  account_label text not null default 'AliExpress',
  ciphertext text,
  key_version text not null default 'v1',
  status text not null default 'awaiting_authorization'
    check (status in ('awaiting_authorization','connected','expired','revoked','error')),
  scopes text[] not null default '{}',
  expires_at timestamptz,
  refresh_expires_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz,
  unique(provider_id,external_account_id)
);
create index if not exists global_supplier_accounts_provider_status_idx
  on public.global_supplier_accounts(provider_id,status) where deleted_at is null;
alter table public.global_supplier_accounts enable row level security;
revoke all on public.global_supplier_accounts from anon,authenticated;

create table if not exists public.global_supplier_oauth_states (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null references public.global_dropship_providers(id) on delete cascade,
  state_hash text not null,
  nonce_hash text not null,
  initiated_by uuid not null references public.profiles(id) on delete cascade,
  redirect_target text not null default '/admin/dropshipping',
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now(),
  unique(provider_id,state_hash)
);
-- Keep OAuth state server-only.
alter table public.global_supplier_oauth_states enable row level security;
revoke all on public.global_supplier_oauth_states from anon,authenticated;

create table if not exists public.global_supplier_integration_audit (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null references public.global_dropship_providers(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  event_type text not null,
  outcome text not null check (outcome in ('started','success','failure','revoked')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists global_supplier_integration_audit_provider_created_idx
  on public.global_supplier_integration_audit(provider_id,created_at desc);
alter table public.global_supplier_integration_audit enable row level security;
revoke all on public.global_supplier_integration_audit from anon,authenticated;

create table if not exists public.global_supplier_webhooks (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null references public.global_dropship_providers(id) on delete cascade,
  account_id uuid references public.global_supplier_accounts(id) on delete cascade,
  external_event_id text,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  processing_error text,
  unique(provider_id,external_event_id)
);
alter table public.global_supplier_webhooks enable row level security;
revoke all on public.global_supplier_webhooks from anon,authenticated;

-- Status-only RPC: never grants authenticated access to ciphertext or refresh tokens.
create or replace function public.get_aliexpress_integration_status()
returns table(status text,account_label text,expires_at timestamptz,refresh_expires_at timestamptz,updated_at timestamptz)
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not public.is_active_account()
    or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  return query
    select a.status,a.account_label,a.expires_at,a.refresh_expires_at,a.updated_at
    from public.global_supplier_accounts a
    where a.provider_id='aliexpress' and a.deleted_at is null
    order by a.updated_at desc limit 1;
end;
$$;
revoke all on function public.get_aliexpress_integration_status() from public,anon;
grant execute on function public.get_aliexpress_integration_status() to authenticated;

update public.global_dropship_providers
set integration_status='awaiting_access',
    public_status_message='بانتظار اعتماد AliExpress الرسمي وبيانات OAuth؛ لا توجد حالة اتصال حية مؤكدة.'
where id='aliexpress';

commit;

begin;

-- Additive provider-health metadata. Apply only to an isolated/test database first.
alter table public.global_dropship_providers
  add column if not exists last_health_check_at timestamptz,
  add column if not exists health_status text,
  add column if not exists health_result jsonb not null default '{}'::jsonb,
  add column if not exists approved_permissions text[] not null default '{}';

create table if not exists public.global_provider_health_checks (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null references public.global_dropship_providers(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  status text not null check (status in ('not_configured','credentials_saved','pending_approval','connected','failed')),
  authentication text not null default 'not_attempted' check (authentication in ('success','failed','not_attempted')),
  api_request text not null default 'not_attempted' check (api_request in ('success','failed','not_attempted')),
  safe_message text not null default '',
  response_time_ms integer check (response_time_ms is null or response_time_ms >= 0),
  response_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists global_provider_health_checks_provider_created_idx
  on public.global_provider_health_checks(provider_id,created_at desc);
alter table public.global_provider_health_checks enable row level security;
revoke all on public.global_provider_health_checks from anon,authenticated;

insert into public.global_dropship_providers(id,display_name,integration_status,capabilities,public_status_message)
values
  ('alibaba','Alibaba.com','awaiting_access','{}'::jsonb,'بانتظار اعتماد التطبيق وصلاحيات Open Platform الرسمية.'),
  ('dsers','DSers','awaiting_access','{}'::jsonb,'بانتظار برنامج Developer أو Custom Sales Channel المعتمد.'),
  ('1688','1688','awaiting_access','{}'::jsonb,'بانتظار اعتماد حساب وواجهات Open Platform الرسمية.'),
  ('temu','Temu','awaiting_access','{}'::jsonb,'بانتظار اعتماد حساب التطبيق والصلاحيات الإقليمية الرسمية.')
on conflict(id) do nothing;

commit;

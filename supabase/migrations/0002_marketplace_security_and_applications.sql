-- Safe additive upgrade: preserve all existing Matjarek data.
do $$ begin
  create type public.merchant_application_status as enum
    ('draft','pending','under_review','needs_changes','approved','rejected');
exception when duplicate_object then null; end $$;
create table if not exists public.merchant_applications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  owner_name text not null,
  phone text not null,
  email text not null,
  address text not null,
  city text not null,
  region text not null,
  store_name text not null,
  business_name text not null,
  description text not null default '',
  logo_url text,
  cover_url text,
  store_address text not null,
  contact_phone text not null,
  social_links jsonb not null default '{}',
  documents jsonb not null default '[]',
  status public.merchant_application_status not null default 'draft',
  terms_accepted_at timestamptz,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id),
  review_note text,
  vendor_id uuid references public.vendors(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Restrict the existing authenticated upload policy to per-user folders.
drop policy if exists storage_authenticated_upload on storage.objects;
create policy storage_authenticated_upload on storage.objects for insert
  with check (auth.uid() is not null and bucket_id in
    ('avatars','vendor-documents','store-media','product-media','invoices')
    and (bucket_id <> 'vendor-documents' or (storage.foldername(name))[1] = auth.uid()::text));
create index if not exists idx_merchant_applications_status_created
  on public.merchant_applications(status, created_at desc);
create index if not exists idx_merchant_applications_owner_created
  on public.merchant_applications(owner_id, created_at desc);
create unique index if not exists idx_one_open_merchant_application_per_owner
  on public.merchant_applications(owner_id)
  where status in ('pending','under_review','needs_changes');
alter table public.merchant_applications enable row level security;
drop policy if exists merchant_applications_read_owner_admin on public.merchant_applications;
create policy merchant_applications_read_owner_admin on public.merchant_applications
  for select using (owner_id = auth.uid() or public.is_admin());
drop policy if exists merchant_applications_insert_owner on public.merchant_applications;
create policy merchant_applications_insert_owner on public.merchant_applications
  for insert with check (owner_id = auth.uid() and status in ('draft','pending') and reviewed_by is null and vendor_id is null);
drop policy if exists merchant_applications_update_owner_admin on public.merchant_applications;
create policy merchant_applications_update_owner_admin on public.merchant_applications
  for update using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());
-- RLS cannot prevent privilege escalation through a profile UPDATE by itself.
create or replace function public.protect_profile_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role
     and not (auth.uid() is null or public.is_admin()) then
    raise exception 'Only an administrator may change account roles';
  end if;
  if new.id is distinct from old.id then
    raise exception 'Profile identity cannot be changed';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_protect_profile_role on public.profiles;
create trigger trg_protect_profile_role before update on public.profiles
  for each row execute function public.protect_profile_role();
-- Store owners can edit store details, but only administrators can approve,
-- reject, or assign ownership/status fields.
create or replace function public.protect_vendor_approval()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.status is distinct from old.status or new.approved_by is distinct from old.approved_by
      or new.approved_at is distinct from old.approved_at or new.owner_id is distinct from old.owner_id)
     and not (auth.uid() is null or public.is_admin()) then
    raise exception 'Only an administrator may change vendor approval or ownership';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_protect_vendor_approval on public.vendors;
create trigger trg_protect_vendor_approval before update on public.vendors
  for each row execute function public.protect_vendor_approval();
-- Owners may only create their own pending application and cannot grant
-- themselves review state, reviewer identity, or a linked approved vendor.
create or replace function public.protect_application_review()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if tg_op = 'UPDATE' and new.owner_id is distinct from old.owner_id then
    raise exception 'Application owner cannot be changed';
  end if;
  if new.status in ('approved','rejected','under_review') or new.reviewed_by is not null
      or new.reviewed_at is not null or new.vendor_id is not null then
    raise exception 'Only an administrator may review merchant applications';
  end if;
  if new.owner_id <> auth.uid() then raise exception 'Application owner must be the current user'; end if;
  return new;
end;
$$;
drop trigger if exists trg_protect_application_review on public.merchant_applications;
create trigger trg_protect_application_review before insert or update on public.merchant_applications
  for each row execute function public.protect_application_review();
drop trigger if exists trg_merchant_applications_updated_at on public.merchant_applications;
create trigger trg_merchant_applications_updated_at before update on public.merchant_applications
  for each row execute function public.set_updated_at();
create or replace function public.notify_merchant_application_submitted()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    insert into public.notifications(user_id, title, body, data)
      select id, '{"en":"New merchant application","ar":"طلب انضمام تاجر جديد"}',
        jsonb_build_object('en', new.store_name, 'ar', new.store_name),
        jsonb_build_object('application_id', new.id)
      from public.profiles where role in ('super_admin','admin');
    insert into public.notifications(user_id, title, body, data)
      values (new.owner_id, '{"en":"Application received","ar":"تم استلام طلبك"}',
        '{"en":"Your merchant application is under review.","ar":"طلبك قيد المراجعة."}',
        jsonb_build_object('application_id', new.id));
  end if;
  return new;
end;
$$;
drop trigger if exists trg_notify_merchant_application_submitted on public.merchant_applications;
create trigger trg_notify_merchant_application_submitted after insert or update of status
  on public.merchant_applications for each row execute function public.notify_merchant_application_submitted();

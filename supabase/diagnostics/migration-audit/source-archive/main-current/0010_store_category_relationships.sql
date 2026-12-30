-- Expand the current vendors model without replacing tables or rewriting ownership.
-- Existing vendor.category_id and product category assignments are preserved and backfilled.

alter table public.categories
  add column if not exists description jsonb not null default '{}'::jsonb;

alter table public.vendors
  add column if not exists description jsonb not null default '{}'::jsonb;
alter table public.vendors add column if not exists slug text;

alter table public.products
  add column if not exists specifications jsonb not null default '{}'::jsonb;

update public.vendors set slug='store-' || left(id::text, 8) where slug is null or btrim(slug)='';
alter table public.vendors alter column slug set not null;
alter table public.vendors alter column slug set default ('store-' || left(gen_random_uuid()::text, 8));
create unique index if not exists vendors_slug_key on public.vendors(slug);

create table if not exists public.vendor_categories (
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (vendor_id, category_id)
);

create index if not exists vendor_categories_category_id_idx
  on public.vendor_categories(category_id, vendor_id);

insert into public.vendor_categories(vendor_id, category_id)
select id, category_id from public.vendors where category_id is not null
on conflict do nothing;

-- Legacy product assignments are valid evidence that a store used that category.
insert into public.vendor_categories(vendor_id, category_id)
select distinct vendor_id, category_id from public.products where category_id is not null
on conflict do nothing;

alter table public.vendor_categories enable row level security;
drop policy if exists vendor_categories_read_public on public.vendor_categories;
create policy vendor_categories_read_public on public.vendor_categories
  for select to anon, authenticated using (
    exists (select 1 from public.vendors v join public.categories c on c.id=vendor_categories.category_id
      where v.id=vendor_categories.vendor_id and v.status='approved' and c.is_active)
    or public.is_admin()
    or public.owns_vendor(vendor_id)
  );
drop policy if exists vendor_categories_admin_write on public.vendor_categories;
create policy vendor_categories_admin_write on public.vendor_categories
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.vendor_categories to anon, authenticated;
grant insert, update, delete on public.vendor_categories to authenticated;
drop policy if exists vendors_admin_insert on public.vendors;
create policy vendors_admin_insert on public.vendors for insert to authenticated with check (public.is_admin());
drop policy if exists vendors_insert_owner on public.vendors;
drop policy if exists vendors_insert_owner_pending on public.vendors;
create policy vendors_insert_owner_pending on public.vendors for insert to authenticated with check (
  owner_id=auth.uid() and status='pending' and approved_by is null and approved_at is null and not is_open
);

-- Row policies alone cannot hide private columns from approved-store reads.
revoke select on public.vendors from anon, authenticated;
grant select (id, owner_id, business_name, owner_name, phone, email, category_id, store_address,
  latitude, longitude, logo_url, banner_url, status, rating, is_open, created_at, updated_at,
  slug, description) on public.vendors to anon, authenticated;
create or replace function public.get_owned_vendor_registration(p_vendor_id uuid)
returns table(commercial_register text, tax_number text, national_id_front_url text, national_id_back_url text)
language sql stable security definer set search_path=public,pg_temp as $$
  select v.commercial_register,v.tax_number,v.national_id_front_url,v.national_id_back_url
  from public.vendors v where v.id=p_vendor_id and v.owner_id=auth.uid()
$$;
grant execute on function public.get_owned_vendor_registration(uuid) to authenticated;

drop policy if exists merchant_documents_upload on storage.objects;
create policy merchant_documents_upload on storage.objects for insert to authenticated
with check (bucket_id='vendor-documents' and ((storage.foldername(name))[1]=auth.uid()::text or public.is_admin()));
drop policy if exists merchant_documents_admin_delete on storage.objects;
create policy merchant_documents_admin_delete on storage.objects for delete to authenticated
using (bucket_id='vendor-documents' and public.is_admin());

create or replace function public.set_vendor_categories(p_vendor_id uuid, p_category_ids uuid[])
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  if not exists (select 1 from public.vendors where id=p_vendor_id) then raise exception 'Store not found'; end if;
  if exists (select 1 from unnest(coalesce(p_category_ids, '{}'::uuid[])) as requested(category_id)
    left join public.categories c on c.id=category_id where c.id is null or not c.is_active) then
    raise exception 'All store categories must exist and be active' using errcode='23514';
  end if;
  delete from public.vendor_categories vc where vc.vendor_id=p_vendor_id
    and not (vc.category_id=any(coalesce(p_category_ids, '{}'::uuid[])));
  insert into public.vendor_categories(vendor_id,category_id)
    select p_vendor_id, requested.category_id from unnest(coalesce(p_category_ids, '{}'::uuid[])) as requested(category_id)
    on conflict do nothing;
end;
$$;
grant execute on function public.set_vendor_categories(uuid, uuid[]) to authenticated;

create or replace function public.enforce_product_vendor_category()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if new.category_id is null then
    if tg_op='UPDATE' and old.category_id is null and new.vendor_id=old.vendor_id then return new; end if;
    raise exception 'A product must belong to a category' using errcode='23514';
  end if;
  if not exists (
    select 1 from public.vendor_categories vc
    join public.categories c on c.id=vc.category_id
    where vc.vendor_id=new.vendor_id and vc.category_id=new.category_id and c.is_active
  ) then
    raise exception 'Product category must be assigned to its store' using errcode='23514';
  end if;
  return new;
end;
$$;

create or replace function public.prevent_removing_used_vendor_category()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if exists (select 1 from public.products p where p.vendor_id=old.vendor_id and p.category_id=old.category_id) then
    raise exception 'Move or reassign this store category products first' using errcode='23503';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
drop trigger if exists vendor_category_used_guard on public.vendor_categories;
create trigger vendor_category_used_guard before delete or update on public.vendor_categories
  for each row execute function public.prevent_removing_used_vendor_category();

drop trigger if exists products_vendor_category_guard on public.products;
create trigger products_vendor_category_guard
  before insert or update of vendor_id, category_id on public.products
  for each row execute function public.enforce_product_vendor_category();

create or replace function public.prevent_vendor_owner_escalation()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.owner_id is distinct from old.owner_id
       or new.status is distinct from old.status
       or new.approved_by is distinct from old.approved_by
       or new.approved_at is distinct from old.approved_at
       or new.rejection_reason is distinct from old.rejection_reason
       or new.category_id is distinct from old.category_id
       or new.commercial_register is distinct from old.commercial_register
       or new.tax_number is distinct from old.tax_number
       or new.national_id_front_url is distinct from old.national_id_front_url
       or new.national_id_back_url is distinct from old.national_id_back_url
    then
      raise exception 'Store ownership and approval fields are admin managed' using errcode='42501';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists vendors_protect_owner_fields on public.vendors;
create trigger vendors_protect_owner_fields before update on public.vendors
  for each row execute function public.prevent_vendor_owner_escalation();

create or replace function public.prevent_product_store_transfer()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if new.vendor_id is distinct from old.vendor_id and not public.is_admin() then
    raise exception 'Only an administrator may transfer a product between stores' using errcode='42501';
  end if;
  return new;
end;
$$;
drop trigger if exists products_protect_vendor_id on public.products;
create trigger products_protect_vendor_id before update of vendor_id on public.products
  for each row execute function public.prevent_product_store_transfer();

create or replace function public.prevent_profile_role_escalation()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if auth.uid() is not null and not public.is_admin()
     and (new.role is distinct from old.role or new.is_active is distinct from old.is_active) then
    raise exception 'Only an administrator may change account roles or status' using errcode='42501';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_protect_role on public.profiles;
create trigger profiles_protect_role before update on public.profiles
  for each row execute function public.prevent_profile_role_escalation();

-- Replace the broad owner policy with role and approval scoped policies.
drop policy if exists products_vendor_write on public.products;
drop policy if exists products_vendor_insert_approved on public.products;
create policy products_vendor_insert_approved on public.products for insert to authenticated
  with check (public.is_admin() or exists (
    select 1 from public.vendors v where v.id=products.vendor_id
      and v.owner_id=auth.uid() and v.status='approved'
  ));
drop policy if exists products_vendor_update_approved on public.products;
create policy products_vendor_update_approved on public.products for update to authenticated
  using (public.is_admin() or exists (
    select 1 from public.vendors v where v.id=products.vendor_id
      and v.owner_id=auth.uid() and v.status='approved'
  ))
  with check (public.is_admin() or exists (
    select 1 from public.vendors v where v.id=products.vendor_id
      and v.owner_id=auth.uid() and v.status='approved'
  ));
drop policy if exists products_vendor_delete_approved on public.products;
create policy products_vendor_delete_approved on public.products for delete to authenticated
  using (public.is_admin() or exists (
    select 1 from public.vendors v where v.id=products.vendor_id
      and v.owner_id=auth.uid() and v.status='approved'
  ));

comment on table public.vendor_categories is 'Categories assigned to a vendor/store; products may only use one of these categories.';

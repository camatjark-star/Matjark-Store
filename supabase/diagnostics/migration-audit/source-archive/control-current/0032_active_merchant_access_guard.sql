-- Keep inactive merchant sessions from reading or changing store operations.
-- Existing vendor and order history remains untouched.
create or replace function public.owns_vendor(target_vendor uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.vendors v
    join public.profiles p on p.id = v.owner_id
    where v.id = target_vendor
      and v.owner_id = auth.uid()
      and v.status = 'approved'
      and p.is_active
  );
$$;

drop policy if exists vendors_update_owner_or_admin on public.vendors;
create policy vendors_update_owner_or_admin on public.vendors
  for update to authenticated
  using (public.is_admin() or public.owns_vendor(id))
  with check (public.is_admin() or public.owns_vendor(id));

drop policy if exists vendors_insert_owner_pending on public.vendors;
create policy vendors_insert_owner_pending on public.vendors
  for insert to authenticated
  with check (
    owner_id = auth.uid()
    and status = 'pending'
    and approved_by is null
    and approved_at is null
    and not is_open
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'vendor' and p.is_active
    )
  );

create or replace function public.get_owned_vendor_registration(p_vendor_id uuid)
returns table(commercial_register text, tax_number text, national_id_front_url text, national_id_back_url text)
language sql
stable
security definer
set search_path = ''
as $$
  select v.commercial_register, v.tax_number, v.national_id_front_url, v.national_id_back_url
  from public.vendors v
  join public.profiles p on p.id = v.owner_id
  where v.id = p_vendor_id and v.owner_id = auth.uid() and p.is_active;
$$;
revoke all on function public.get_owned_vendor_registration(uuid) from public, anon;
grant execute on function public.get_owned_vendor_registration(uuid) to authenticated;

drop policy if exists merchant_documents_read on storage.objects;
create policy merchant_documents_read on storage.objects for select to authenticated
using (
  bucket_id = 'vendor-documents'
  and (
    public.is_admin()
    or (
      (storage.foldername(name))[1] = auth.uid()::text
      and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_active)
    )
  )
);

drop policy if exists storage_merchant_documents_upload on storage.objects;
drop policy if exists merchant_documents_upload on storage.objects;
create policy merchant_documents_upload on storage.objects for insert to authenticated
with check (
  bucket_id = 'vendor-documents'
  and (
    public.is_admin()
    or (
      (storage.foldername(name))[1] = auth.uid()::text
      and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_active)
    )
  )
);

drop policy if exists merchant_documents_owner_update on storage.objects;
create policy merchant_documents_owner_update on storage.objects for update to authenticated
using (
  bucket_id = 'vendor-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_active)
)
with check (
  bucket_id = 'vendor-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_active)
);

drop policy if exists merchant_documents_owner_delete on storage.objects;
create policy merchant_documents_owner_delete on storage.objects for delete to authenticated
using (
  bucket_id = 'vendor-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_active)
);

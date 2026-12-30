-- Tighten legacy broad Storage policies that are permissive alongside the
-- bucket-specific vendor-document policies. Other buckets keep their prior rules.
drop policy if exists storage_owner_delete on storage.objects;
create policy storage_owner_delete on storage.objects for delete to public
using (
  public.is_admin()
  or (
    owner = auth.uid()
    and (
      bucket_id <> 'vendor-documents'
      or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_active)
    )
  )
);

drop policy if exists storage_owner_update_delete on storage.objects;
create policy storage_owner_update_delete on storage.objects for update to public
using (
  public.is_admin()
  or (
    owner = auth.uid()
    and (
      bucket_id <> 'vendor-documents'
      or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_active)
    )
  )
)
with check (
  public.is_admin()
  or (
    owner = auth.uid()
    and (
      bucket_id <> 'vendor-documents'
      or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_active)
    )
  )
);

drop policy if exists storage_private_owner_read on storage.objects;
create policy storage_private_owner_read on storage.objects for select to public
using (
  public.is_admin()
  or (
    owner = auth.uid()
    and (
      bucket_id <> 'vendor-documents'
      or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_active)
    )
  )
  or bucket_id = any (array['avatars', 'store-media', 'product-media'])
);

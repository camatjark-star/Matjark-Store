-- Row-level security does not apply to TRUNCATE. Keep API roles on row-scoped operations.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;

alter default privileges for role postgres in schema public
  revoke truncate, references, trigger on tables from anon, authenticated;

-- Scope Storage writes to the authenticated user's own media folder or an owned store.
drop policy if exists storage_authenticated_upload on storage.objects;
drop policy if exists merchant_documents_upload on storage.objects;
create policy storage_profile_upload on storage.objects for insert to authenticated
with check (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);
create policy storage_merchant_documents_upload on storage.objects for insert to authenticated
with check (bucket_id='vendor-documents' and (storage.foldername(name))[1]=auth.uid()::text);
create policy storage_store_media_upload on storage.objects for insert to authenticated
with check (bucket_id in ('store-media','product-media') and
  (public.is_admin() or public.owns_vendor(nullif((storage.foldername(name))[1],'')::uuid)));
create policy storage_invoice_admin_upload on storage.objects for insert to authenticated
with check (bucket_id='invoices' and public.is_admin());

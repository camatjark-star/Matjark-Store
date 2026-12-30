-- Allow customers to upload a private checkout receipt before an order exists.
drop policy if exists payment_receipt_staging_insert on storage.objects;
create policy payment_receipt_staging_insert on storage.objects
for insert to authenticated
with check (
  bucket_id='payment-receipts'
  and (storage.foldername(name))[1]='staging'
  and (storage.foldername(name))[2]=auth.uid()::text
  and storage.filename(name) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.receipt$'
  and public.is_active_account()
);

drop policy if exists payment_receipt_staging_read on storage.objects;
create policy payment_receipt_staging_read on storage.objects
for select to authenticated
using (
  bucket_id='payment-receipts'
  and (storage.foldername(name))[1]='staging'
  and (storage.foldername(name))[2]=auth.uid()::text
  and public.is_active_account()
);

drop policy if exists payment_receipt_staging_delete on storage.objects;
create policy payment_receipt_staging_delete on storage.objects
for delete to authenticated
using (
  bucket_id='payment-receipts'
  and (storage.foldername(name))[1]='staging'
  and (storage.foldername(name))[2]=auth.uid()::text
  and public.is_active_account()
);

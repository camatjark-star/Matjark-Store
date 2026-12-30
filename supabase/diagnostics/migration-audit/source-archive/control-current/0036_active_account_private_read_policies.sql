-- Revoke private reads as soon as an account is deactivated, even if a
-- previously issued access token has not expired yet.
create or replace function public.is_active_account()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active
  );
$$;
grant execute on function public.is_active_account() to anon, authenticated;

drop policy if exists storage_profile_upload on storage.objects;
create policy storage_profile_upload on storage.objects for insert to authenticated
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.is_active_account()
);

drop policy if exists storage_owner_delete on storage.objects;
create policy storage_owner_delete on storage.objects for delete to public
using (public.is_admin() or (owner = auth.uid() and public.is_active_account()));

drop policy if exists storage_owner_update_delete on storage.objects;
create policy storage_owner_update_delete on storage.objects for update to public
using (public.is_admin() or (owner = auth.uid() and public.is_active_account()))
with check (public.is_admin() or (owner = auth.uid() and public.is_active_account()));

drop policy if exists storage_private_owner_read on storage.objects;
create policy storage_private_owner_read on storage.objects for select to public
using (
  public.is_admin()
  or (owner = auth.uid() and public.is_active_account())
  or bucket_id = any (array['avatars', 'store-media', 'product-media'])
);

drop policy if exists addresses_owner on public.addresses;
create policy addresses_owner on public.addresses for all to public
using ((user_id = auth.uid() and public.is_active_account()) or public.is_admin())
with check ((user_id = auth.uid() and public.is_active_account()) or public.is_admin());

drop policy if exists carts_owner on public.carts;
create policy carts_owner on public.carts for all to public
using (user_id = auth.uid() and public.is_active_account())
with check (user_id = auth.uid() and public.is_active_account());

drop policy if exists cart_items_owner on public.cart_items;
create policy cart_items_owner on public.cart_items for all to public
using (
  public.is_active_account()
  and exists (select 1 from public.carts c where c.id = cart_items.cart_id and c.user_id = auth.uid())
)
with check (
  public.is_active_account()
  and exists (select 1 from public.carts c where c.id = cart_items.cart_id and c.user_id = auth.uid())
);

drop policy if exists favorites_owner_all on public.favorites;
create policy favorites_owner_all on public.favorites for all to public
using (user_id = auth.uid() and public.is_active_account())
with check (user_id = auth.uid() and public.is_active_account());

drop policy if exists notifications_owner on public.notifications;
create policy notifications_owner on public.notifications for all to public
using ((user_id = auth.uid() and public.is_active_account()) or public.is_admin())
with check ((user_id = auth.uid() and public.is_active_account()) or public.is_admin());

drop policy if exists merchant_applications_insert_owner on public.merchant_applications;
create policy merchant_applications_insert_owner on public.merchant_applications for insert to public
with check (
  owner_id = auth.uid() and public.is_active_account()
  and status in ('draft', 'pending') and reviewed_by is null and vendor_id is null
);
drop policy if exists merchant_applications_read_owner_admin on public.merchant_applications;
create policy merchant_applications_read_owner_admin on public.merchant_applications for select to public
using ((owner_id = auth.uid() and public.is_active_account()) or public.is_admin());
drop policy if exists merchant_applications_update_owner_admin on public.merchant_applications;
create policy merchant_applications_update_owner_admin on public.merchant_applications for update to public
using ((owner_id = auth.uid() and public.is_active_account()) or public.is_admin())
with check ((owner_id = auth.uid() and public.is_active_account()) or public.is_admin());

drop policy if exists audit_insert_authenticated on public.audit_logs;
create policy audit_insert_authenticated on public.audit_logs for insert to public
with check (actor_id = auth.uid() and public.is_active_account());

drop policy if exists tracking_related on public.delivery_tracking;
create policy tracking_related on public.delivery_tracking for all to public
using (
  (driver_id = auth.uid() and public.is_active_account())
  or public.is_admin()
  or exists (
    select 1 from public.orders o
    where o.id = delivery_tracking.order_id
      and o.customer_id = auth.uid() and public.is_active_account()
  )
)
with check ((driver_id = auth.uid() and public.is_active_account()) or public.is_admin());

drop policy if exists profiles_select_own_or_admin on public.profiles;
create policy profiles_select_own_or_admin on public.profiles for select to public
using ((id = auth.uid() and public.is_active_account()) or public.is_admin());
drop policy if exists profiles_update_own_or_admin on public.profiles;
create policy profiles_update_own_or_admin on public.profiles for update to public
using ((id = auth.uid() and public.is_active_account()) or public.is_admin())
with check ((id = auth.uid() and public.is_active_account()) or public.is_admin());

drop policy if exists vendors_read_approved_or_related on public.vendors;
create policy vendors_read_approved_or_related on public.vendors for select to public
using (
  status = 'approved'
  or (owner_id = auth.uid() and public.is_active_account())
  or public.is_admin()
);

drop policy if exists orders_customer_insert on public.orders;
create policy orders_customer_insert on public.orders for insert to public
with check (customer_id = auth.uid() and public.is_active_account());
drop policy if exists orders_related_read on public.orders;
create policy orders_related_read on public.orders for select to public
using (
  (customer_id = auth.uid() and public.is_active_account())
  or (driver_id = auth.uid() and public.is_active_account())
  or public.is_admin()
  or public.owns_vendor(vendor_id)
);
drop policy if exists orders_related_update on public.orders;
create policy orders_related_update on public.orders for update to public
using (
  (driver_id = auth.uid() and public.is_active_account())
  or public.is_admin() or public.owns_vendor(vendor_id)
)
with check (
  (driver_id = auth.uid() and public.is_active_account())
  or public.is_admin() or public.owns_vendor(vendor_id)
);

drop policy if exists order_items_customer_insert on public.order_items;
create policy order_items_customer_insert on public.order_items for insert to public
with check (
  public.is_active_account()
  and exists (select 1 from public.orders o where o.id = order_items.order_id and o.customer_id = auth.uid())
);
drop policy if exists order_items_related_read on public.order_items;
create policy order_items_related_read on public.order_items for select to public
using (
  exists (
    select 1 from public.orders o
    where o.id = order_items.order_id
      and (
        (o.customer_id = auth.uid() and public.is_active_account())
        or (o.driver_id = auth.uid() and public.is_active_account())
        or public.is_admin() or public.owns_vendor(o.vendor_id)
      )
  )
);

drop policy if exists payments_related_read on public.payments;
create policy payments_related_read on public.payments for select to public
using (
  exists (
    select 1 from public.orders o
    where o.id = payments.order_id
      and ((o.customer_id = auth.uid() and public.is_active_account()) or public.is_admin() or public.owns_vendor(o.vendor_id))
  )
);
drop policy if exists invoices_related on public.invoices;
create policy invoices_related on public.invoices for select to public
using (
  public.is_admin()
  or exists (
    select 1 from public.orders o
    where o.id = invoices.order_id
      and ((o.customer_id = auth.uid() and public.is_active_account()) or public.owns_vendor(o.vendor_id))
  )
);

drop policy if exists parent_orders_related_read on public.parent_orders;
create policy parent_orders_related_read on public.parent_orders for select to public
using (
  (customer_id = auth.uid() and public.is_active_account())
  or public.is_admin()
  or exists (select 1 from public.orders o where o.parent_order_id = id and public.owns_vendor(o.vendor_id))
);

drop policy if exists coupon_usages_related_read on public.coupon_usages;
create policy coupon_usages_related_read on public.coupon_usages for select to authenticated
using (
  public.is_admin()
  or (user_id = auth.uid() and public.is_active_account())
  or public.owns_vendor(vendor_id)
);

drop policy if exists wallet_tx_owner on public.wallet_transactions;
create policy wallet_tx_owner on public.wallet_transactions for select to public
using (
  exists (
    select 1 from public.wallets w
    where w.id = wallet_transactions.wallet_id
      and ((w.user_id = auth.uid() and public.is_active_account()) or public.is_admin())
  )
);
drop policy if exists wallet_owner on public.wallets;
create policy wallet_owner on public.wallets for select to public
using ((user_id = auth.uid() and public.is_active_account()) or public.is_admin());

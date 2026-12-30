create or replace function public.get_merchant_order_customer_contacts(p_order_ids uuid[])
returns table(order_id uuid, customer_name text, customer_email text, customer_phone text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, p.full_name, p.email, p.phone
  from public.orders o
  join public.vendors v on v.id = o.vendor_id
  join public.profiles p on p.id = o.customer_id
  where o.id = any(coalesce(p_order_ids, array[]::uuid[]))
    and v.owner_id = auth.uid()
    and v.status = 'approved'::public.approval_status
    and public.is_active_account();
$$;

revoke all on function public.get_merchant_order_customer_contacts(uuid[]) from public, anon;
grant execute on function public.get_merchant_order_customer_contacts(uuid[]) to authenticated;

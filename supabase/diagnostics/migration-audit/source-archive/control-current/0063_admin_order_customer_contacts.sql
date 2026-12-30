create or replace function public.get_admin_order_customer_contacts(p_order_ids uuid[])
returns table(order_id uuid, customer_name text, customer_email text, customer_phone text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, p.full_name, p.email, p.phone
  from public.orders o
  join public.profiles p on p.id = o.customer_id
  where o.id = any(coalesce(p_order_ids, array[]::uuid[]))
    and public.is_active_account()
    and (
      public.is_admin()
      or public.has_staff_permission('orders.manage')
    );
$$;

revoke all on function public.get_admin_order_customer_contacts(uuid[]) from public, anon;
grant execute on function public.get_admin_order_customer_contacts(uuid[]) to authenticated;

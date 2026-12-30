-- Preserve financial invoice history when a child order is removed or archived.
alter table public.invoices drop constraint if exists invoices_order_id_fkey;
alter table public.invoices add constraint invoices_order_id_fkey foreign key(order_id) references public.orders(id) on delete restrict;

create or replace function public.admin_set_customer_active(p_customer_id uuid,p_active boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  if p_customer_id is null or p_customer_id=auth.uid() then raise exception 'Invalid customer account'; end if;
  update public.profiles set is_active=p_active,updated_at=now()
  where id=p_customer_id and role='customer';
  if not found then return false; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(auth.uid(),case when p_active then 'customer_activated' else 'customer_deactivated' end,'profile',p_customer_id,jsonb_build_object('is_active',p_active));
  return true;
end;
$$;
revoke all on function public.admin_set_customer_active(uuid,boolean) from public,anon;
grant execute on function public.admin_set_customer_active(uuid,boolean) to authenticated;

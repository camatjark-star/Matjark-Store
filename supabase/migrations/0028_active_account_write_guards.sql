create or replace function public.guard_active_customer_writes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_cart_id uuid;
  v_active boolean;
begin
  if auth.uid() is null then
    if tg_op='DELETE' then return old; else return new; end if;
  end if;

  if tg_table_name='cart_items' then
    if tg_op='DELETE' then v_cart_id:=old.cart_id; else v_cart_id:=new.cart_id; end if;
    select c.user_id into v_user_id from public.carts c where c.id=v_cart_id;
  elsif tg_table_name='parent_orders' then
    if tg_op='DELETE' then v_user_id:=old.customer_id; else v_user_id:=new.customer_id; end if;
  elsif tg_op='DELETE' then
    v_user_id:=old.user_id;
  else
    v_user_id:=new.user_id;
  end if;

  if v_user_id=auth.uid() then
    select p.is_active into v_active from public.profiles p where p.id=v_user_id;
    if not coalesce(v_active,false) then raise exception 'Customer account is inactive' using errcode='42501'; end if;
  end if;

  if tg_op='DELETE' then return old; else return new; end if;
end;
$$;

drop trigger if exists active_customer_carts_guard on public.carts;
create trigger active_customer_carts_guard before insert or update or delete on public.carts
for each row execute function public.guard_active_customer_writes();
drop trigger if exists active_customer_cart_items_guard on public.cart_items;
create trigger active_customer_cart_items_guard before insert or update or delete on public.cart_items
for each row execute function public.guard_active_customer_writes();
drop trigger if exists active_customer_addresses_guard on public.addresses;
create trigger active_customer_addresses_guard before insert or update or delete on public.addresses
for each row execute function public.guard_active_customer_writes();
drop trigger if exists active_customer_favorites_guard on public.favorites;
create trigger active_customer_favorites_guard before insert or update or delete on public.favorites
for each row execute function public.guard_active_customer_writes();
drop trigger if exists active_customer_parent_orders_guard on public.parent_orders;
create trigger active_customer_parent_orders_guard before insert or update or delete on public.parent_orders
for each row execute function public.guard_active_customer_writes();

revoke all on function public.guard_active_customer_writes() from public,anon,authenticated;

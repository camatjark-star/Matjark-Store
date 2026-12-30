create or replace function public.restore_cancelled_order_inventory()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'cancelled' and old.status is distinct from new.status then
    perform p.id
    from public.products p
    join (
      select oi.product_id
      from public.order_items oi
      where oi.order_id = new.id and oi.product_id is not null
      group by oi.product_id
      order by oi.product_id
    ) ordered_products on ordered_products.product_id = p.id
    for update of p;

    perform set_config('matjark.inventory_reason', 'Restock after cancelling order ' || new.order_number, true);

    update public.products p
    set stock_quantity = p.stock_quantity + cancelled_items.quantity
    from (
      select oi.product_id, sum(oi.quantity)::bigint as quantity
      from public.order_items oi
      where oi.order_id = new.id and oi.product_id is not null
      group by oi.product_id
    ) cancelled_items
    where p.id = cancelled_items.product_id;
  end if;
  return new;
end;
$$;

revoke all on function public.restore_cancelled_order_inventory() from public, anon, authenticated;
drop trigger if exists trg_restock_cancelled_order on public.orders;
create trigger trg_restock_cancelled_order
after update of status on public.orders
for each row execute function public.restore_cancelled_order_inventory();

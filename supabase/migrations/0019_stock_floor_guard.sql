create or replace function public.enforce_nonnegative_product_stock()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if new.stock_quantity < 0 then
    raise exception 'Product stock cannot be negative' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_nonnegative_product_stock() from public,anon,authenticated;
drop trigger if exists products_nonnegative_stock_guard on public.products;
create trigger products_nonnegative_stock_guard before insert or update of stock_quantity on public.products
  for each row execute function public.enforce_nonnegative_product_stock();

create or replace function public.adjust_product_inventory(p_product_id uuid,p_delta integer,p_reason text)
returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare
  item public.products%rowtype;
  note text := left(btrim(coalesce(p_reason,'')),240);
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_delta=0 or note='' then raise exception 'A non-zero quantity and reason are required'; end if;
  select * into item from public.products where id=p_product_id for update;
  if not found then raise exception 'Product not found' using errcode='P0002'; end if;
  if not public.is_admin() and not public.owns_vendor(item.vendor_id) then
    raise exception 'Store access required' using errcode='42501';
  end if;
  if item.stock_quantity+p_delta<0 then raise exception 'Inventory cannot become negative' using errcode='23514'; end if;
  perform set_config('matjark.inventory_reason',note,true);
  update public.products set stock_quantity=stock_quantity+p_delta where id=item.id;
  return item.stock_quantity+p_delta;
end;
$$;
revoke all on function public.adjust_product_inventory(uuid,integer,text) from public,anon;
grant execute on function public.adjust_product_inventory(uuid,integer,text) to authenticated;

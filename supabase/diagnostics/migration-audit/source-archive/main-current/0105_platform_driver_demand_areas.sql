begin;

-- Expose only coarse, aggregated pickup-demand cells to approved platform drivers.
-- No customer coordinates, addresses, order IDs, or vendor names are returned.
create or replace function public.get_platform_driver_demand_areas()
returns table(center_latitude double precision, center_longitude double precision, intensity smallint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null
      or not public.is_active_account()
      or public.current_app_role() <> 'driver'::public.user_role
      or not exists (
        select 1
        from public.driver_profiles d
        where d.user_id = auth.uid()
          and d.driver_type = 'platform'
      ) then
    raise exception 'Active platform driver account required' using errcode = '42501';
  end if;

  return query
    with grouped_areas as (
      select
        round(v.latitude, 1)::double precision as center_latitude,
        round(v.longitude, 1)::double precision as center_longitude,
        count(*)::bigint as active_orders
      from public.orders o
      join public.vendors v on v.id = o.vendor_id
      where o.delivery_driver_type = 'platform'
        and o.driver_id is null
        and o.admin_deleted_at is null
        and o.status in ('accepted', 'preparing', 'ready')
        and v.latitude between -90 and 90
        and v.longitude between -180 and 180
      group by round(v.latitude, 1), round(v.longitude, 1)
    )
    select
      g.center_latitude,
      g.center_longitude,
      case
        when g.active_orders >= 8 then 4::smallint
        when g.active_orders >= 4 then 3::smallint
        when g.active_orders >= 2 then 2::smallint
        else 1::smallint
      end as intensity
    from grouped_areas g
    order by g.active_orders desc
    limit 80;
end;
$$;

revoke all on function public.get_platform_driver_demand_areas() from public, anon;
grant execute on function public.get_platform_driver_demand_areas() to authenticated;

commit;

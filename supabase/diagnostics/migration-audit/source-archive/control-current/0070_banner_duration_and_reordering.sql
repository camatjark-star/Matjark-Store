alter table public.banners
  add column if not exists display_duration_seconds integer not null default 6;

alter table public.banners
  drop constraint if exists banners_display_duration_seconds_range;
alter table public.banners
  add constraint banners_display_duration_seconds_range
  check (display_duration_seconds between 3 and 30);

create or replace function public.reorder_banners(p_banner_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_found integer;
begin
  if not public.has_staff_permission('marketing.manage') then
    raise exception 'Permission denied';
  end if;
  v_count := coalesce(cardinality(p_banner_ids), 0);
  if v_count > 100 or (select count(distinct id) from unnest(coalesce(p_banner_ids, '{}'::uuid[])) as ids(id)) <> v_count then
    raise exception 'Invalid banner order';
  end if;
  select count(*) into v_found from public.banners where id = any(coalesce(p_banner_ids, '{}'::uuid[]));
  if v_found <> v_count then raise exception 'Banner list changed'; end if;
  update public.banners b
  set sort_order = ordered.position::integer
  from unnest(coalesce(p_banner_ids, '{}'::uuid[])) with ordinality as ordered(id, position)
  where b.id = ordered.id;
end;
$$;

revoke all on function public.reorder_banners(uuid[]) from public, anon;
grant execute on function public.reorder_banners(uuid[]) to authenticated;

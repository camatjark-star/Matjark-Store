begin;

-- Local supplier categories are sections within the one local-products store.
-- Keep this helper's UUID result for existing callers, but stop returning or
-- recreating legacy per-category stores that are now paused.
create or replace function public.ensure_local_category_store(p_category_id uuid)
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare
  v_root_id uuid;
  v_category public.categories%rowtype;
  v_store_id uuid;
begin
  if p_category_id is null then
    raise exception 'A local product section is required' using errcode='23514';
  end if;

  v_root_id:=public.global_root_category_id(p_category_id);
  if v_root_id is null or v_root_id is distinct from p_category_id then
    raise exception 'Local product category must be an active main category' using errcode='23514';
  end if;

  select * into v_category
  from public.categories
  where id=p_category_id and is_active and parent_id is null;
  if not found then
    raise exception 'Local product main category was not found' using errcode='23514';
  end if;

  select store.id into v_store_id
  from public.local_category_stores store
  where store.store_slug='local-products'
    and store.category_id is null
    and store.status='active';
  if v_store_id is null then
    raise exception 'The canonical local-products store is unavailable' using errcode='23514';
  end if;

  return v_store_id;
end;
$$;

notify pgrst,'reload schema';
commit;

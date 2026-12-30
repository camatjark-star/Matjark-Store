begin;

create table if not exists public.global_category_stores (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null unique references public.categories(id) on delete restrict,
  store_slug text not null unique,
  name jsonb not null default '{"ar":"منتجات عالمية","en":"Global Products"}'::jsonb,
  image_url text,
  description jsonb not null default '{}'::jsonb,
  status text not null default 'active' check (status in ('active','paused','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.products add column if not exists global_store_id uuid
  references public.global_category_stores(id) on delete restrict;
create index if not exists products_global_store_idx
  on public.products(global_store_id,created_at desc) where catalog_scope='global';

create or replace function public.global_root_category_id(p_category_id uuid)
returns uuid language sql stable security definer set search_path='' as $$
  with recursive ancestors(id,parent_id,visited) as (
    select c.id,c.parent_id,array[c.id] from public.categories c
    where c.id=p_category_id and c.is_active
    union all
    select parent.id,parent.parent_id,ancestors.visited||parent.id
    from public.categories parent
    join ancestors on ancestors.parent_id=parent.id
    where parent.is_active and not parent.id=any(ancestors.visited)
  )
  select id from ancestors where parent_id is null limit 1;
$$;
revoke all on function public.global_root_category_id(uuid) from public,anon,authenticated;

create or replace function public.ensure_global_category_store(p_category_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_root_id uuid;
  v_category public.categories%rowtype;
  v_store_id uuid;
  v_slug text;
begin
  v_root_id:=public.global_root_category_id(p_category_id);
  if v_root_id is null then
    raise exception 'Global product category must resolve to an active root category' using errcode='23514';
  end if;
  select * into v_category from public.categories where id=v_root_id and is_active;
  if not found then raise exception 'Global root category was not found' using errcode='23514'; end if;
  v_slug:='global-'||coalesce(nullif(left(regexp_replace(lower(coalesce(v_category.slug,'')),'[^a-z0-9-]+','-','g'),48),''),'category')||'-'||left(replace(v_root_id::text,'-',''),10);
  insert into public.global_category_stores(category_id,store_slug,name,image_url,description)
    values(v_root_id,v_slug,'{"ar":"منتجات عالمية","en":"Global Products"}'::jsonb,v_category.image_url,
      jsonb_build_object('ar','منتجات عالمية في تصنيف '||coalesce(v_category.name->>'ar',''),
        'en','Global products in '||coalesce(v_category.name->>'en','')))
    on conflict(category_id) do update set updated_at=now()
    returning id into v_store_id;
  return v_store_id;
end;
$$;
revoke all on function public.ensure_global_category_store(uuid) from public,anon,authenticated;

create or replace function public.assign_global_product_category_store()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.catalog_scope='global' then
    if new.category_id is null then
      raise exception 'A global product requires a platform category' using errcode='23514';
    end if;
    new.global_store_id:=public.ensure_global_category_store(new.category_id);
  else
    new.global_store_id:=null;
  end if;
  return new;
end;
$$;
revoke all on function public.assign_global_product_category_store() from public,anon,authenticated;
drop trigger if exists products_global_category_store on public.products;
create trigger products_global_category_store
  before insert or update of catalog_scope,category_id,global_store_id on public.products
  for each row execute function public.assign_global_product_category_store();

-- Backfill existing global products without deleting or changing their source data.
update public.products set global_store_id=public.ensure_global_category_store(category_id)
where catalog_scope='global' and category_id is not null;

alter table public.global_category_stores enable row level security;
revoke all on public.global_category_stores from anon,authenticated;
grant select on public.global_category_stores to anon,authenticated;
drop policy if exists global_category_stores_public_select on public.global_category_stores;
create policy global_category_stores_public_select on public.global_category_stores for select to anon,authenticated
  using (status='active' and exists(select 1 from public.categories c where c.id=category_id and c.is_active));
drop policy if exists global_category_stores_admin_select on public.global_category_stores;
create policy global_category_stores_admin_select on public.global_category_stores for select to authenticated
  using (public.is_active_account() and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')));

create or replace function public.is_global_product_public(p_product_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(
    select 1 from public.global_product_sources s
    join public.global_dropship_suppliers supplier on supplier.id=s.supplier_id
    join public.products p on p.id=s.product_id
    join public.global_category_stores store on store.id=p.global_store_id
    join public.categories category on category.id=store.category_id
    where s.product_id=p_product_id and s.source_status='published'
      and supplier.status='active' and store.status='active' and category.is_active
  );
$$;
revoke all on function public.is_global_product_public(uuid) from public;
grant execute on function public.is_global_product_public(uuid) to anon,authenticated;

create or replace function public.set_global_product_status(p_product_id uuid,p_status text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  v_source public.global_product_sources%rowtype;
  v_actor uuid:=auth.uid();
begin
  if v_actor is null or not public.is_active_account()
    or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_product_id is null or p_status is null or p_status not in ('review','approved','published','paused','archived','rejected') then
    raise exception 'Invalid global product status' using errcode='22023';
  end if;
  select * into v_source from public.global_product_sources where product_id=p_product_id for update;
  if not found then raise exception 'Global product not found' using errcode='P0002'; end if;
  if p_status='published' and (v_source.approved_at is null or not exists(
    select 1 from public.products p
    join public.global_dropship_suppliers supplier on supplier.id=v_source.supplier_id
    join public.global_category_stores store on store.id=p.global_store_id
    where p.id=p_product_id and p.catalog_scope='global' and p.admin_deleted_at is null
      and supplier.status='active' and store.status='active'
      and p.price>0 and (v_source.allow_loss or coalesce(nullif(p.discount_price,0),p.price)>=v_source.landed_cost_snapshot)
      and public.global_root_category_id(p.category_id)=store.category_id
      and jsonb_array_length(p.images)>0 and p.stock_quantity>0
      and (not exists(select 1 from public.product_variants option where option.product_id=p.id)
        or exists(select 1 from public.product_variants option where option.product_id=p.id and option.is_available and option.stock_quantity>0))
  )) then
    raise exception 'Global product must be approved and valid in an active category store before publishing' using errcode='23514';
  end if;
  update public.global_product_sources set source_status=p_status,
    approved_by=case when p_status='approved' then v_actor else approved_by end,
    approved_at=case when p_status='approved' then now() else approved_at end,updated_at=now()
    where product_id=p_product_id;
  update public.products set is_available=(p_status='published'),updated_at=now()
    where id=p_product_id and catalog_scope='global';
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_product_status_changed','product',p_product_id,
      jsonb_build_object('from',v_source.source_status,'to',p_status));
  return true;
end;
$$;
revoke all on function public.set_global_product_status(uuid,text) from public,anon;
grant execute on function public.set_global_product_status(uuid,text) to authenticated;

create or replace function public.set_global_category_store_status(p_store_id uuid,p_status text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();
begin
  if v_actor is null or not public.is_active_account()
    or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_status is null or p_status not in ('active','paused','archived') then raise exception 'Invalid global store status' using errcode='22023'; end if;
  update public.global_category_stores set status=p_status,updated_at=now() where id=p_store_id;
  if not found then raise exception 'Global category store was not found' using errcode='P0002'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_category_store_status_changed','global_category_store',p_store_id,jsonb_build_object('status',p_status));
  return true;
end;
$$;
revoke all on function public.set_global_category_store_status(uuid,text) from public,anon;
grant execute on function public.set_global_category_store_status(uuid,text) to authenticated;

create or replace function public.get_global_category_store_summaries()
returns table(
  store_id uuid,store_slug text,store_name jsonb,image_url text,store_description jsonb,store_status text,
  created_at timestamptz,category_id uuid,category_name jsonb,category_slug text,
  product_count bigint,published_count bigint,review_count bigint,unavailable_count bigint
)
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not public.is_active_account()
    or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  return query
    select store.id,store.store_slug,store.name,store.image_url,store.description,store.status,store.created_at,
      category.id,category.name,category.slug,
      count(distinct product.id),
      count(distinct product.id) filter(where source.source_status='published'),
      count(distinct product.id) filter(where source.source_status in ('draft','review')),
      count(distinct product.id) filter(where product.stock_quantity<=0)
    from public.global_category_stores store
    join public.categories category on category.id=store.category_id
    left join public.products product on product.global_store_id=store.id and product.catalog_scope='global' and product.admin_deleted_at is null
    left join public.global_product_sources source on source.product_id=product.id
    group by store.id,category.id
    order by category.sort_order,store.created_at;
end;
$$;
revoke all on function public.get_global_category_store_summaries() from public,anon;
grant execute on function public.get_global_category_store_summaries() to authenticated;

notify pgrst,'reload schema';

commit;
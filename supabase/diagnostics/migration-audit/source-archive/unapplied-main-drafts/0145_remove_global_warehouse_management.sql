begin;

-- Remove Matjark-managed global warehouse inventory only. Provider API inventory,
-- provider warehouse IDs, and product source metadata remain on imported products.

do $$
declare v_definition text; v_updated text;
begin
  if to_regprocedure('public.create_parent_order_with_options_unkeyed(uuid,text,text)') is not null then
    v_definition:=pg_get_functiondef('public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure);
    if position('global_warehouse_inventory' in v_definition)>0 then
      v_updated:=regexp_replace(v_definition,
        E'(?s)  perform wi\\.id from public\\.global_warehouse_inventory wi.*?cart\\.user_id=v_customer;[[:space:]]*', '', 'g');
      v_updated:=regexp_replace(v_updated,
        E'(?s)  update public\\.global_warehouse_inventory wi set on_hand=.*?  update public\\.products p set stock_quantity=p\\.stock_quantity-g\\.qty,updated_at=now\\(\\)',
        '  update public.products p set stock_quantity=p.stock_quantity-g.qty,updated_at=now()', 'g');
      if position('global_warehouse_inventory' in v_updated)>0 then
        raise exception 'Could not safely remove global warehouse checkout stock logic';
      end if;
      execute v_updated;
    end if;
  end if;

  if to_regprocedure('public.cleanup_cancelled_global_order()') is not null then
    v_definition:=pg_get_functiondef('public.cleanup_cancelled_global_order()'::regprocedure);
    if position('global_warehouse_' in v_definition)>0 then
      v_updated:=regexp_replace(v_definition,
        E'(?s)    for v_move in select movement\\.\\* from public\\.global_warehouse_movements movement.*?    end loop;[[:space:]]*', '', 'g');
      v_updated:=regexp_replace(v_updated,E'v_move record;[[:space:]]*','', 'g');
      if position('global_warehouse_' in v_updated)>0 then
        raise exception 'Could not safely remove global warehouse cancellation stock logic';
      end if;
      execute v_updated;
    end if;
  end if;
end;
$$;

create or replace function public.assert_global_cart_moq(p_customer_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();
begin
  if v_actor is null or v_actor<>p_customer_id then raise exception 'Authentication required' using errcode='42501'; end if;
  if exists(
    with lines as (
      select ci.id as cart_item_id,ci.quantity,p.id as product_id,p.category_id,s.provider_id,s.supplier_id,
        ci.variant_id,pv.id as selected_variant_id,
        round((case when p.discount_price is not null and p.discount_price<p.price then p.discount_price else p.price end)+coalesce(pv.price_delta,0),2) as unit_price
      from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
      join public.global_product_sources s on s.product_id=p.id
      left join public.product_variants pv on pv.id=ci.variant_id and pv.product_id=p.id
      where c.user_id=p_customer_id and p.catalog_scope='global'
    ), resolved as (
      select l.*,r.id as rule_id,r.scope,r.minimum_quantity,r.minimum_order_value_egp,
        row_number() over(partition by l.cart_item_id order by case r.scope when 'variant' then 1 when 'product' then 2
          when 'supplier' then 3 when 'provider' then 4 when 'category' then 5 when 'global' then 6 else 99 end,r.created_at desc) as priority
      from lines l join public.global_moq_rules r on r.is_active and (
        (r.scope='variant' and r.variant_id=l.selected_variant_id) or (r.scope='product' and r.product_id=l.product_id)
        or (r.scope='supplier' and r.supplier_id=l.supplier_id) or (r.scope='provider' and r.provider_id=l.provider_id)
        or (r.scope='category' and r.category_id=l.category_id) or r.scope='global'
      )
    ), effective as (select * from resolved where priority=1), totals as (
      select rule_id,min(minimum_quantity) as minimum_quantity,min(minimum_order_value_egp) as minimum_value,
        sum(quantity)::integer as quantity,sum(unit_price*quantity) as order_value from effective group by rule_id
    ) select 1 from totals where quantity<minimum_quantity or order_value<minimum_value
  ) then raise exception 'Global MOQ is not met' using errcode='23514'; end if;
  return true;
end;
$$;
revoke all on function public.assert_global_cart_moq(uuid) from public,anon,authenticated;

do $$
begin
  if to_regprocedure('public.assert_global_moq(jsonb)') is not null then
    execute $fn$
      create or replace function public.assert_global_moq(p_lines jsonb)
      returns boolean language plpgsql security definer set search_path='' as $body$
      declare v_rule record;
      begin
        if jsonb_typeof(p_lines)<>'array' then raise exception 'Global checkout items are invalid' using errcode='22023'; end if;
        for v_rule in
          select chosen.id,chosen.name,chosen.scope,chosen.minimum_order_value_egp,chosen.minimum_quantity,
            sum((line.value->>'unit_price')::numeric*(line.value->>'quantity')::integer) as order_value,
            sum((line.value->>'quantity')::integer)::integer as order_quantity
          from jsonb_array_elements(p_lines) line
          cross join lateral (
            select rule.id,rule.name,rule.scope,rule.minimum_order_value_egp,rule.minimum_quantity
            from public.global_moq_rules rule
            where rule.is_active and (
              rule.scope='global'
              or (rule.scope='provider' and rule.provider_id=line.value->>'provider_id')
              or (rule.scope='supplier' and rule.supplier_id=(line.value->>'supplier_id')::uuid)
              or (rule.scope='category' and rule.category_id=(line.value->>'category_id')::uuid)
              or (rule.scope='product' and rule.product_id=(line.value->>'product_id')::uuid)
              or (rule.scope='variant' and rule.variant_id=nullif(line.value->>'variant_id','')::uuid)
            )
            order by case rule.scope when 'variant' then 6 when 'product' then 5 when 'supplier' then 4
              when 'provider' then 3 when 'category' then 2 else 1 end desc
            limit 1
          ) chosen
          group by chosen.id,chosen.name,chosen.scope,chosen.minimum_order_value_egp,chosen.minimum_quantity
        loop
          if (v_rule.minimum_order_value_egp is not null and v_rule.order_value<v_rule.minimum_order_value_egp)
            or (v_rule.minimum_quantity is not null and v_rule.order_quantity<v_rule.minimum_quantity) then
            raise exception 'Global MOQ was not met for rule %',v_rule.name using errcode='23514',
              detail=jsonb_build_object('rule_id',v_rule.id,'scope',v_rule.scope,'minimum_order_value_egp',v_rule.minimum_order_value_egp,
                'actual_order_value_egp',v_rule.order_value,'minimum_quantity',v_rule.minimum_quantity,'actual_quantity',v_rule.order_quantity)::text;
          end if;
        end loop;
        return true;
      end;
      $body$;
    $fn$;
    revoke all on function public.assert_global_moq(jsonb) from public,anon,authenticated;
  end if;
end;
$$;

delete from public.global_moq_rules where scope='warehouse';
update public.global_moq_rules set warehouse_id=null where warehouse_id is not null;
alter table public.global_moq_rules drop constraint if exists global_moq_rules_scope_check;
alter table public.global_moq_rules drop constraint if exists global_moq_scope_without_warehouse_check;
alter table public.global_moq_rules add constraint global_moq_scope_without_warehouse_check
  check (scope in ('global','provider','supplier','category','product','variant'));

-- Stop global product creation from assigning Matjark-managed warehouses.
do $$
begin
  if to_regprocedure('public.create_global_catalog_product_before_warehouse_link(jsonb)') is not null then
    execute $fn$
      create or replace function public.create_global_catalog_product(p_input jsonb)
      returns uuid language plpgsql security definer set search_path='' as $body$
      declare v_actor uuid:=auth.uid();
      begin
        if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
          raise exception 'Catalog management permission required' using errcode='42501';
        end if;
        return public.create_global_catalog_product_before_warehouse_link(p_input);
      end;
      $body$;
    $fn$;
    revoke all on function public.create_global_catalog_product(jsonb) from public,anon;
    grant execute on function public.create_global_catalog_product(jsonb) to authenticated;
  end if;
end;
$$;

drop function if exists public.set_global_product_warehouse(uuid,uuid);
drop function if exists public.save_global_warehouse(uuid,jsonb);
drop function if exists public.upsert_global_warehouse(jsonb);
drop function if exists public.adjust_global_warehouse_inventory(uuid,uuid,uuid,integer,integer,text,text,text,text);
drop function if exists public.adjust_global_warehouse_inventory(uuid,uuid,uuid,text,integer,numeric,text,text);

-- Clear only internal warehouse links; provider inventory and source variants stay intact.
do $$
begin
  if to_regclass('public.global_product_sources') is not null and exists(
    select 1 from information_schema.columns where table_schema='public' and table_name='global_product_sources' and column_name='warehouse_id'
  ) then update public.global_product_sources set warehouse_id=null where warehouse_id is not null; end if;
  if to_regclass('public.global_fulfillments') is not null and exists(
    select 1 from information_schema.columns where table_schema='public' and table_name='global_fulfillments' and column_name='warehouse_id'
  ) then update public.global_fulfillments set warehouse_id=null where warehouse_id is not null; end if;
  if to_regclass('public.global_shipping_quotes') is not null and exists(
    select 1 from information_schema.columns where table_schema='public' and table_name='global_shipping_quotes' and column_name='intermediate_warehouse_id'
  ) then update public.global_shipping_quotes set intermediate_warehouse_id=null where intermediate_warehouse_id is not null; end if;
end;
$$;

do $$
declare v_fk record;
begin
  if to_regclass('public.global_warehouses') is not null then
    for v_fk in select conrelid::regclass as table_name,conname from pg_constraint
      where contype='f' and confrelid='public.global_warehouses'::regclass
    loop
      execute format('alter table %s drop constraint %I',v_fk.table_name,v_fk.conname);
    end loop;
  end if;
end;
$$;

drop table if exists public.global_warehouse_inventory_events cascade;
drop table if exists public.global_warehouse_movements cascade;
drop table if exists public.global_warehouse_inventory cascade;
drop table if exists public.global_warehouses cascade;

notify pgrst,'reload schema';
commit;

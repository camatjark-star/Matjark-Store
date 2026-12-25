-- Driver progress is recorded server-side against the currently assigned platform driver.
-- Delivery proof stays private and is readable only by the assigned driver, order customer,
-- or an administrator with the delivery management permission.

alter table public.orders
  add column if not exists driver_arrived_store_at timestamptz,
  add column if not exists driver_arrived_customer_at timestamptz,
  add column if not exists delivery_proof_path text;

create table if not exists public.driver_delivery_stage_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  driver_id uuid not null references auth.users(id) on delete restrict,
  stage text not null check (stage in ('arrived_store','picked_up','arrived_customer','delivered')),
  occurred_at timestamptz not null default now(),
  unique (order_id, driver_id, stage)
);
create index if not exists driver_delivery_stage_events_driver_time_idx
  on public.driver_delivery_stage_events(driver_id, occurred_at desc);

alter table public.driver_delivery_stage_events enable row level security;
revoke all on public.driver_delivery_stage_events from public, anon, authenticated;
grant select on public.driver_delivery_stage_events to authenticated;
drop policy if exists driver_delivery_stage_events_related_read on public.driver_delivery_stage_events;
create policy driver_delivery_stage_events_related_read on public.driver_delivery_stage_events for select to authenticated
  using (
    public.is_admin() or public.has_staff_permission('drivers.manage')
    or exists (
      select 1 from public.orders o
      where o.id=driver_delivery_stage_events.order_id
        and (o.customer_id=auth.uid() or o.driver_id=auth.uid())
    )
  );

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('driver-delivery-proofs','driver-delivery-proofs',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists driver_delivery_proof_upload on storage.objects;
create policy driver_delivery_proof_upload on storage.objects for insert to authenticated
  with check (
    bucket_id='driver-delivery-proofs'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and (storage.foldername(name))[2]=auth.uid()::text
    and exists (
      select 1 from public.orders o
      where o.id::text=(storage.foldername(name))[1]
        and o.driver_id=auth.uid() and o.delivery_driver_type='platform'
        and o.status='out_for_delivery' and o.admin_deleted_at is null
    )
  );

drop policy if exists driver_delivery_proof_read on storage.objects;
create policy driver_delivery_proof_read on storage.objects for select to authenticated
  using (
    bucket_id='driver-delivery-proofs'
    and exists (
      select 1 from public.orders o
      where o.id::text=(storage.foldername(name))[1]
        and o.delivery_proof_path=storage.objects.name
        and (
          o.customer_id=auth.uid() or o.driver_id=auth.uid()
          or public.is_admin() or public.has_staff_permission('drivers.manage')
        )
    )
  );

drop policy if exists driver_delivery_proof_orphan_cleanup on storage.objects;
create policy driver_delivery_proof_orphan_cleanup on storage.objects for delete to authenticated
  using (
    bucket_id='driver-delivery-proofs'
    and (storage.foldername(name))[2]=auth.uid()::text
    and exists (
      select 1 from public.orders o
      where o.id::text=(storage.foldername(name))[1] and o.driver_id=auth.uid()
        and o.delivery_driver_type='platform' and o.status='out_for_delivery'
        and o.delivery_proof_path is distinct from storage.objects.name
    )
  );

create or replace function public.guard_driver_delivery_progress()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if (new.driver_id is distinct from old.driver_id or new.delivery_driver_type is distinct from old.delivery_driver_type) then
    new.driver_arrived_store_at:=null;
    new.driver_arrived_customer_at:=null;
    new.delivery_proof_path:=null;
  end if;
  if (new.driver_arrived_store_at is distinct from old.driver_arrived_store_at
      or new.driver_arrived_customer_at is distinct from old.driver_arrived_customer_at
      or new.delivery_proof_path is distinct from old.delivery_proof_path)
    and coalesce(current_setting('matjark.driver_delivery_progress_rpc',true),'')<>'on'
    and coalesce(current_setting('matjark.driver_assignment_rpc',true),'')<>'on' then
    raise exception 'Driver delivery progress must use the authorized workflow' using errcode='42501';
  end if;
  if old.driver_id=auth.uid() and public.current_app_role()='driver'::public.user_role
      and old.delivery_driver_type='platform' and new.status is distinct from old.status
      and coalesce(current_setting('matjark.driver_delivery_progress_rpc',true),'')<>'on' then
    raise exception 'Platform driver status transitions must use the delivery progress workflow' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_driver_delivery_progress() from public,anon,authenticated;
drop trigger if exists orders_guard_driver_delivery_progress on public.orders;
create trigger orders_guard_driver_delivery_progress before update on public.orders
  for each row execute function public.guard_driver_delivery_progress();

create or replace function public.record_driver_delivery_stage(p_order_id uuid,p_stage text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_order public.orders%rowtype;
begin
  if auth.uid() is null or not public.is_active_account()
      or public.current_app_role()<>'driver'::public.user_role then
    raise exception 'Active driver account required' using errcode='42501';
  end if;
  if p_stage is null or p_stage not in ('arrived_store','picked_up','arrived_customer','delivered') then
    raise exception 'Unknown delivery stage' using errcode='22023';
  end if;

  select * into v_order from public.orders o
    where o.id=p_order_id and o.driver_id=auth.uid() and o.delivery_driver_type='platform'
      and o.admin_deleted_at is null
    for update;
  if not found then raise exception 'Order is not assigned to this platform driver' using errcode='42501'; end if;
  if exists(select 1 from public.driver_delivery_stage_events e where e.order_id=p_order_id and e.stage=p_stage and e.driver_id=auth.uid()) then
    return true;
  end if;

  perform set_config('matjark.driver_delivery_progress_rpc','on',true);
  if p_stage='arrived_store' then
    if v_order.status not in ('accepted','preparing','ready') then
      raise exception 'Store arrival is not valid for this order status' using errcode='23514';
    end if;
    update public.orders set driver_arrived_store_at=now() where id=p_order_id;
  elsif p_stage='picked_up' then
    if v_order.status<>'ready' or v_order.driver_arrived_store_at is null then
      raise exception 'Arrive at the store after it is ready before pickup' using errcode='23514';
    end if;
    update public.orders set status='out_for_delivery',driver_pickup_confirmed_at=coalesce(driver_pickup_confirmed_at,now()) where id=p_order_id;
  elsif p_stage='arrived_customer' then
    if v_order.status<>'out_for_delivery' or v_order.driver_pickup_confirmed_at is null then
      raise exception 'Customer arrival requires a picked-up order' using errcode='23514';
    end if;
    update public.orders set driver_arrived_customer_at=now() where id=p_order_id;
  else
    if v_order.status<>'out_for_delivery' or v_order.driver_arrived_customer_at is null then
      raise exception 'Record customer arrival before delivery completion' using errcode='23514';
    end if;
    update public.orders set status='delivered' where id=p_order_id;
  end if;

  insert into public.driver_delivery_stage_events(order_id,driver_id,stage)
    values(p_order_id,auth.uid(),p_stage) on conflict(order_id,driver_id,stage) do nothing;
  return true;
end;
$$;

create or replace function public.set_driver_delivery_proof(p_order_id uuid,p_storage_path text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_order public.orders%rowtype;
begin
  if auth.uid() is null or not public.is_active_account()
      or public.current_app_role()<>'driver'::public.user_role then
    raise exception 'Active driver account required' using errcode='42501';
  end if;
  select * into v_order from public.orders o
    where o.id=p_order_id and o.driver_id=auth.uid() and o.delivery_driver_type='platform'
      and o.status='out_for_delivery' and o.admin_deleted_at is null
    for update;
  if not found then raise exception 'Proof is only allowed for your active platform delivery' using errcode='42501'; end if;
  if p_storage_path !~ ('^'||p_order_id::text||'/'||auth.uid()::text||'/[0-9a-f-]{36}[.](jpg|png|webp)$') then
    raise exception 'Delivery proof path is invalid' using errcode='22023';
  end if;
  if not exists(select 1 from storage.objects s where s.bucket_id='driver-delivery-proofs'
      and s.name=p_storage_path and s.owner_id=auth.uid()::text) then
    raise exception 'Uploaded proof does not belong to the assigned driver' using errcode='42501';
  end if;
  if v_order.delivery_proof_path is not null and v_order.delivery_proof_path<>p_storage_path then
    raise exception 'Delivery proof is already recorded' using errcode='23505';
  end if;
  perform set_config('matjark.driver_delivery_progress_rpc','on',true);
  update public.orders set delivery_proof_path=p_storage_path where id=p_order_id;
  return true;
end;
$$;

revoke all on function public.guard_driver_delivery_progress() from public,anon,authenticated;
revoke all on function public.record_driver_delivery_stage(uuid,text) from public,anon;
revoke all on function public.set_driver_delivery_proof(uuid,text) from public,anon;
grant execute on function public.record_driver_delivery_stage(uuid,text) to authenticated;
grant execute on function public.set_driver_delivery_proof(uuid,text) to authenticated;

do $$
begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='driver_delivery_stage_events') then
    alter publication supabase_realtime add table public.driver_delivery_stage_events;
  end if;
end $$;

-- Notification campaign images use the existing public store-media bucket.
drop policy if exists storage_notification_media_upload on storage.objects;
create policy storage_notification_media_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'store-media'
    and (storage.foldername(name))[1] = 'admin'
    and (storage.foldername(name))[2] = 'notifications'
    and public.has_staff_permission('notifications.manage')
  );

-- Load campaign push statistics in one scoped query instead of one RPC per campaign.
create or replace function public.get_notification_campaign_delivery_summaries(p_campaign_ids uuid[])
returns table(campaign_id uuid, recipient_count integer, push_delivered integer, push_pending integer, push_failed integer, push_skipped integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_staff_permission('notifications.manage') then
    raise exception 'Notification management permission required' using errcode='42501';
  end if;
  return query
    select c.id, c.recipient_count,
      count(o.id) filter(where o.status='delivered')::int,
      count(o.id) filter(where o.status in ('pending','processing'))::int,
      count(o.id) filter(where o.status='dead')::int,
      count(o.id) filter(where o.status='skipped')::int
    from public.notification_campaigns c
    left join public.notifications n on n.data->>'campaign_id'=c.id::text
    left join public.push_delivery_outbox o on o.notification_id=n.id
    where c.id = any(coalesce(p_campaign_ids, '{}'::uuid[]))
    group by c.id, c.recipient_count;
end;
$$;
revoke all on function public.get_notification_campaign_delivery_summaries(uuid[]) from public, anon;
grant execute on function public.get_notification_campaign_delivery_summaries(uuid[]) to authenticated;

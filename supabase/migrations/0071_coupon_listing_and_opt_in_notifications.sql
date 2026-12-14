-- The admin coupon screen orders by creation time; older installations did not
-- have this column, which made the post-create list query fail with 42703.
alter table public.coupons
  add column if not exists created_at timestamptz not null default now();

create index if not exists coupons_created_at_idx
  on public.coupons(created_at desc);

-- A newly created coupon enters the in-app inbox of active customers who
-- explicitly consented to marketing offers. The notification insert also
-- enters the existing push-delivery outbox through its notifications trigger.
create or replace function public.notify_customers_of_new_coupon()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  store_name text;
  discount_label text;
  starts_note_ar text := '';
  starts_note_en text := '';
begin
  if not new.is_active then return new; end if;

  select coalesce(nullif(btrim(v.business_name), ''), 'MATJARK')
    into store_name
    from public.vendors v
   where v.id = new.vendor_id;
  store_name := coalesce(store_name, 'MATJARK');

  discount_label := new.discount_value::text ||
    case when new.discount_type = 'percentage' then '%' else ' ' || new.currency end;

  if new.starts_at > now() then
    starts_note_ar := ' يبدأ في ' || to_char(new.starts_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI') || ' UTC.';
    starts_note_en := ' Starts at ' || to_char(new.starts_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI') || ' UTC.';
  end if;

  insert into public.notifications(user_id, title, body, category, recipient_role, vendor_id, dedupe_key, data)
  select
    p.id,
    jsonb_build_object('ar', 'كوبون جديد من ' || store_name, 'en', 'New coupon from ' || store_name),
    jsonb_build_object(
      'ar', 'استخدم الكود ' || new.code || ' للحصول على خصم ' || discount_label || '.' || starts_note_ar,
      'en', 'Use code ' || new.code || ' for ' || discount_label || ' off.' || starts_note_en
    ),
    'marketing_offers',
    'customer'::public.user_role,
    new.vendor_id,
    'coupon:new:' || new.id::text,
    jsonb_build_object(
      'source', 'coupon_created',
      'coupon_id', new.id,
      'coupon_code', new.code,
      'vendor_id', new.vendor_id,
      'href', '/store',
      'starts_at', new.starts_at,
      'ends_at', new.ends_at
    )
  from public.profiles p
  join public.notification_preferences pref
    on pref.user_id = p.id
   and pref.category = 'marketing_offers'
   and pref.marketing_consent = true
  where p.is_active
    and p.role = 'customer'::public.user_role;

  return new;
end;
$$;

revoke all on function public.notify_customers_of_new_coupon() from public, anon, authenticated;
drop trigger if exists coupons_notify_opted_in_customers on public.coupons;
create trigger coupons_notify_opted_in_customers
  after insert on public.coupons
  for each row execute function public.notify_customers_of_new_coupon();

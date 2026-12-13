-- Existing deployments may have created used_listings before seller contact fields were added.
-- Keep legacy rows readable while requiring consented contact details on new or edited listings.
alter table public.used_listings
  add column if not exists contact_phone text,
  add column if not exists contact_phone_consent_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname='used_listings_contact_phone_format_check' and conrelid='public.used_listings'::regclass) then
    alter table public.used_listings add constraint used_listings_contact_phone_format_check
      check (contact_phone is null or contact_phone ~ '^\+[1-9][0-9]{7,14}$') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname='used_listings_contact_phone_consent_check' and conrelid='public.used_listings'::regclass) then
    alter table public.used_listings add constraint used_listings_contact_phone_consent_check
      check (contact_phone is null or contact_phone_consent_at is not null) not valid;
  end if;
end $$;

create or replace function public.require_used_listing_contact_consent()
returns trigger language plpgsql set search_path='' as $$
declare content_changed boolean:=false; owner_edit boolean:=false;
begin
  if tg_op='UPDATE' then
    content_changed:=new.category_id is distinct from old.category_id or new.title is distinct from old.title
      or new.description is distinct from old.description or new.price is distinct from old.price
      or new.contact_phone is distinct from old.contact_phone or new.condition is distinct from old.condition
      or new.brand is distinct from old.brand or new.model is distinct from old.model or new.location is distinct from old.location;
    owner_edit:=auth.uid()=old.owner_id;
  end if;
  if tg_op='INSERT' or (tg_op='UPDATE' and content_changed and owner_edit) then
    if new.contact_phone is null or new.contact_phone_consent_at is null or new.contact_phone !~ '^\+[1-9][0-9]{7,14}$' then
      raise exception 'A valid contact phone and explicit consent are required' using errcode='23514';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.require_used_listing_contact_consent() from public,anon,authenticated;
drop trigger if exists used_listings_require_contact_consent on public.used_listings;
create trigger used_listings_require_contact_consent before insert or update on public.used_listings
  for each row execute function public.require_used_listing_contact_consent();

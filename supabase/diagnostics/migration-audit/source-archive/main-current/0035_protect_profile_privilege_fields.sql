-- Prevent self-reactivation and enforce owner-only role assignment in the DB,
-- not only in the employee-management UI.
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_role public.user_role := public.current_app_role();
begin
  if new.id is distinct from old.id then
    raise exception 'Profile identity cannot be changed' using errcode = '42501';
  end if;

  if new.role is distinct from old.role and auth.uid() is not null then
    if actor_role <> 'super_admin' or new.id = auth.uid() or old.role = 'super_admin' then
      raise exception 'Only the application owner may change another non-owner role' using errcode = '42501';
    end if;
  end if;

  if new.is_active is distinct from old.is_active and auth.uid() is not null then
    if new.id = auth.uid()
      or actor_role not in ('admin', 'super_admin')
      or (actor_role = 'admin' and old.role <> 'customer') then
      raise exception 'Not permitted to change this account active state' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.protect_profile_role() from public, anon, authenticated;

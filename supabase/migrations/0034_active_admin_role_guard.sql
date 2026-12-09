-- Revoke database-backed admin roles immediately when the account is inactive,
-- including requests made with a still-valid access token.
create or replace function public.current_app_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select p.role
      from public.profiles p
      where p.id = auth.uid() and p.is_active
    ),
    'guest'::public.user_role
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_app_role() in ('super_admin', 'admin');
$$;

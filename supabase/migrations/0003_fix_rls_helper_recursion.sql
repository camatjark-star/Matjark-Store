-- RLS helper functions read profiles/vendors, whose RLS policies also invoke
-- these helpers. Run them as the table owner to prevent recursive policy checks.
create or replace function public.current_app_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.role from public.profiles as p where p.id = auth.uid()),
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
  select public.current_app_role() in ('super_admin','admin');
$$;
create or replace function public.owns_vendor(target_vendor uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.vendors as v
    where v.id = target_vendor and v.owner_id = auth.uid() and v.status = 'approved'
  );
$$;

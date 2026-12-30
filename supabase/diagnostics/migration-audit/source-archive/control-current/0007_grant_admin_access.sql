insert into public.profiles (id, email, full_name, role)
select
  auth_user.id,
  auth_user.email,
  coalesce(auth_user.raw_user_meta_data->>'full_name', auth_user.email),
  'super_admin'::public.user_role
from auth.users as auth_user
where lower(auth_user.email) = 'ca.matjark@gmail.com'
on conflict (id) do update set
  email = excluded.email,
  role = 'super_admin'::public.user_role;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.email),
    case
      when lower(new.email) in ('ca.markode@gmail.com', 'ca.matjark@gmail.com')
        then 'super_admin'::public.user_role
      else 'customer'::public.user_role
    end
  )
  on conflict (id) do update set
    email = excluded.email,
    role = case
      when lower(excluded.email) in ('ca.markode@gmail.com', 'ca.matjark@gmail.com')
        then 'super_admin'::public.user_role
      else public.profiles.role
    end;

  insert into public.wallets (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$function$;

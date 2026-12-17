alter table public.addresses
  add column if not exists phone text;

update public.addresses a
set phone = p.phone
from public.profiles p
where p.id = a.user_id
  and a.phone is null
  and nullif(btrim(p.phone), '') is not null;

notify pgrst, 'reload schema';

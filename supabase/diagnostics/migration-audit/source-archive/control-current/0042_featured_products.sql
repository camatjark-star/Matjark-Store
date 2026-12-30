alter table public.products
  add column if not exists is_featured boolean not null default false;

create index if not exists products_public_featured_idx
  on public.products (is_featured, created_at desc)
  where is_available = true;

create or replace function public.guard_product_featured_flag()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.is_featured and not public.is_admin() then
      raise exception 'Only administrators can change product featured status' using errcode = '42501';
    end if;
  elsif new.is_featured is distinct from old.is_featured and not public.is_admin() then
    raise exception 'Only administrators can change product featured status' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_product_featured_flag on public.products;
create trigger guard_product_featured_flag
before insert or update of is_featured on public.products
for each row execute function public.guard_product_featured_flag();

revoke all on function public.guard_product_featured_flag() from public, anon, authenticated;

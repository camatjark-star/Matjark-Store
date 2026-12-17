create or replace function public.get_admin_merchant_finance_statement(
  p_vendor_id uuid,p_from timestamptz default null,p_to timestamptz default null,
  p_page integer default 1,p_page_size integer default 50
)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.has_staff_permission('settlements.manage') then
    raise exception 'Settlement permission required' using errcode='42501';
  end if;
  return public.get_merchant_finance_statement(p_vendor_id,p_from,p_to,p_page,p_page_size);
end;
$$;
revoke all on function public.get_admin_merchant_finance_statement(uuid,timestamptz,timestamptz,integer,integer) from public,anon;
grant execute on function public.get_admin_merchant_finance_statement(uuid,timestamptz,timestamptz,integer,integer) to authenticated;

select pg_notify('pgrst','reload schema');

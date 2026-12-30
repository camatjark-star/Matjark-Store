-- Preserve the old RPC signature for older clients, but route it through the
-- authoritative checkout implementation so it cannot bypass current settings.
create or replace function public.create_parent_order(p_address_id uuid, p_notes text default null)
returns table(parent_order_id uuid, order_number text, total_amount numeric)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  select * from public.create_parent_order_with_options(p_address_id, p_notes, 'cash');
end;
$$;

revoke all on function public.create_parent_order(uuid, text) from public, anon;
grant execute on function public.create_parent_order(uuid, text) to authenticated;
comment on function public.create_parent_order(uuid, text) is
  'Compatibility wrapper that routes legacy callers through the settings-aware checkout RPC using cash.';

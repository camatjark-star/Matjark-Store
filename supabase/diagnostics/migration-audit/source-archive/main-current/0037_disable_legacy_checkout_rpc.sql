-- The old two-argument checkout does not honor current payment/shipping
-- settings or the latest coupon allocation rules. The app uses the options RPC.
revoke all on function public.create_parent_order(uuid, text) from public, anon, authenticated;

comment on function public.create_parent_order(uuid, text) is
  'Deprecated legacy checkout RPC. Execution is revoked; use create_parent_order_with_options.';

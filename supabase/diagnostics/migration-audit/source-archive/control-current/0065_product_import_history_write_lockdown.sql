-- Import history is written only inside the atomic SECURITY DEFINER import RPC.
revoke insert,update,delete,truncate,references,trigger on public.product_import_jobs from public,anon,authenticated;
grant select on public.product_import_jobs to authenticated;

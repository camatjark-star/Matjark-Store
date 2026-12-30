begin;

create or replace function public.is_safe_global_https_url(
  p_url text,
  p_max_length integer,
  p_reject_userinfo boolean default false
)
returns boolean
language sql
immutable
parallel safe
set search_path=''
as $$
  select p_url is not null
    and p_max_length > 8
    and char_length(p_url) between 9 and p_max_length
    and lower(left(p_url,8))='https://'
    and translate(p_url,' '||chr(9)||chr(10)||chr(11)||chr(12)||chr(13),'')=p_url
    and (
      not coalesce(p_reject_userinfo,false)
      or position('@' in split_part(substring(p_url from 9), '/', 1))=0
    );
$$;

revoke all on function public.is_safe_global_https_url(text,integer,boolean)
  from public,anon,authenticated;

do $$
declare
  v_definition text;
  v_updated text;
begin
  v_definition:=pg_get_functiondef('public.create_global_catalog_product(jsonb)'::regprocedure);
  v_updated:=replace(
    v_definition,
    $old$p_input->>'source_url' !~ '^https://[^[:space:]]{1,1200}$' or p_input->>'source_url' ~* '^https://[^/]*@'$old$,
    $new$not public.is_safe_global_https_url(p_input->>'source_url',1200,true)$new$
  );
  if v_updated=v_definition then
    raise exception 'Expected source URL validation was not found in create_global_catalog_product; migration stopped';
  end if;
  execute v_updated;

  v_definition:=pg_get_functiondef(
    'public.persist_global_product_import_metadata(uuid,jsonb,jsonb,jsonb,text)'::regprocedure
  );
  v_updated:=replace(
    v_definition,
    $old$coalesce(image.value->>'source_url','') !~ '^https://[^[:space:]]{1,2000}$'$old$,
    $new$not public.is_safe_global_https_url(image.value->>'source_url',2000,false)$new$
  );
  if v_updated=v_definition then
    raise exception 'Expected image source URL validation was not found in persist_global_product_import_metadata; migration stopped';
  end if;
  execute v_updated;
end;
$$;

commit;

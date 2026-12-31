CREATE OR REPLACE FUNCTION public.global_root_category_id(p_category_id uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with recursive ancestors(id,parent_id,visited) as (
    select c.id,c.parent_id,array[c.id] from public.categories c
    where c.id=p_category_id and c.is_active
    union all
    select parent.id,parent.parent_id,ancestors.visited||parent.id
    from public.categories parent
    join ancestors on ancestors.parent_id=parent.id
    where parent.is_active and not parent.id=any(ancestors.visited)
  )
  select id from ancestors where parent_id is null limit 1;
$function$


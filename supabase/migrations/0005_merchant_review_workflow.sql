create or replace function public.review_merchant_application(
  p_application_id uuid,
  p_status public.merchant_application_status,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_application public.merchant_applications%rowtype;
begin
  if not public.is_admin() then raise exception 'Administrator access required'; end if;
  if p_status not in ('under_review','needs_changes','rejected') then
    raise exception 'Unsupported review status';
  end if;
  if p_status in ('needs_changes','rejected') and nullif(trim(p_note),'') is null then
    raise exception 'A review note is required';
  end if;
  select * into v_application from public.merchant_applications
    where id=p_application_id for update;
  if not found then raise exception 'Application not found'; end if;
  if v_application.status not in ('pending','under_review','needs_changes') then
    raise exception 'Application is not open for review';
  end if;
  update public.merchant_applications
    set status=p_status,reviewed_at=now(),reviewed_by=auth.uid(),review_note=nullif(trim(p_note),'')
    where id=p_application_id;
  insert into public.notifications(user_id,title,body,data)
    values(v_application.owner_id,
      '{"en":"Merchant application update","ar":"تحديث طلب التاجر"}',
      jsonb_build_object('en',coalesce(nullif(trim(p_note),''),p_status::text),'ar',coalesce(nullif(trim(p_note),''),p_status::text)),
      jsonb_build_object('application_id',p_application_id,'status',p_status::text));
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'merchant_application_reviewed','merchant_application',p_application_id,
      jsonb_build_object('status',p_status::text));
end;
$$;
revoke all on function public.review_merchant_application(uuid,public.merchant_application_status,text) from public,anon;
grant execute on function public.review_merchant_application(uuid,public.merchant_application_status,text) to authenticated;

create or replace function public.approve_merchant_application(p_application_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_application public.merchant_applications%rowtype;
  v_vendor_id uuid;
begin
  if not public.is_admin() then raise exception 'Administrator access required'; end if;
  select * into v_application from public.merchant_applications
    where id=p_application_id for update;
  if not found then raise exception 'Application not found'; end if;
  if v_application.status not in ('pending','under_review','needs_changes') then
    raise exception 'Application is not open for approval';
  end if;
  if nullif(trim(v_application.commercial_register),'') is null
     or nullif(trim(v_application.tax_number),'') is null
     or nullif(trim(v_application.national_id_front_path),'') is null
     or nullif(trim(v_application.national_id_back_path),'') is null then
    raise exception 'Business registration and identity documents are required before approval';
  end if;
  insert into public.vendors(
    owner_id,business_name,owner_name,phone,email,commercial_register,tax_number,
    store_address,national_id_front_url,national_id_back_url,logo_url,banner_url,documents,
    status,approved_by,approved_at,is_open
  ) values (
    v_application.owner_id,v_application.business_name,v_application.owner_name,
    v_application.contact_phone,v_application.email,v_application.commercial_register,
    v_application.tax_number,v_application.store_address,v_application.national_id_front_path,
    v_application.national_id_back_path,v_application.logo_url,v_application.cover_url,
    v_application.documents,'approved',auth.uid(),now(),false
  ) returning id into v_vendor_id;
  update public.merchant_applications
    set status='approved',reviewed_at=now(),reviewed_by=auth.uid(),vendor_id=v_vendor_id,review_note=null
    where id=p_application_id;
  update public.profiles set role='vendor' where id=v_application.owner_id;
  insert into public.notifications(user_id,title,body,data)
    values(v_application.owner_id,
      '{"en":"Your merchant application was approved","ar":"تم قبول طلب انضمامك كتاجر"}',
      '{"en":"You can now manage your store.","ar":"يمكنك الآن إدارة متجرك."}',
      jsonb_build_object('application_id',p_application_id,'vendor_id',v_vendor_id));
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'merchant_application_approved','merchant_application',p_application_id,
      jsonb_build_object('vendor_id',v_vendor_id));
  return v_vendor_id;
end;
$$;
revoke all on function public.approve_merchant_application(uuid) from public,anon;
grant execute on function public.approve_merchant_application(uuid) to authenticated;

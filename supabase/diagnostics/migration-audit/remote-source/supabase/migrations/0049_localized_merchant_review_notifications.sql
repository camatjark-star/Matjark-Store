-- Keep application review notifications human-readable, localized, and directly actionable.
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
  v_note text:=left(btrim(coalesce(p_note,'')),1000);
  v_status_ar text;
  v_status_en text;
begin
  if not public.is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  if p_status not in ('under_review','needs_changes','rejected') then raise exception 'Unsupported review status' using errcode='22023'; end if;
  if p_status in ('needs_changes','rejected') and v_note='' then raise exception 'A review note is required' using errcode='22023'; end if;

  select * into v_application from public.merchant_applications where id=p_application_id for update;
  if not found then raise exception 'Application not found' using errcode='P0002'; end if;
  if v_application.status not in ('pending','under_review','needs_changes') then raise exception 'Application is not open for review' using errcode='23514'; end if;
  if v_application.status=p_status and coalesce(v_application.review_note,'')=coalesce(nullif(v_note,''),'') then
    raise exception 'Application review status and note are unchanged' using errcode='22023';
  end if;

  update public.merchant_applications
    set status=p_status, reviewed_at=now(), reviewed_by=auth.uid(), review_note=nullif(v_note,'')
    where id=p_application_id;

  v_status_ar:=case p_status
    when 'under_review' then 'بدأت الإدارة مراجعة طلبك.'
    when 'needs_changes' then 'يرجى استكمال البيانات المطلوبة في طلبك.'
    when 'rejected' then 'تعذر قبول طلب الانضمام كتاجر.'
    else 'تم تحديث طلب التاجر.' end;
  v_status_en:=case p_status
    when 'under_review' then 'Our team has started reviewing your application.'
    when 'needs_changes' then 'Please update the requested information in your application.'
    when 'rejected' then 'Your merchant application was not approved.'
    else 'Your merchant application was updated.' end;

  insert into public.notifications(user_id,title,body,data)
    values(v_application.owner_id,
      jsonb_build_object('en','Merchant application update','ar','تحديث طلب التاجر'),
      jsonb_build_object(
        'en',case when v_note<>'' then v_status_en||' Admin note: '||v_note else v_status_en end,
        'ar',case when v_note<>'' then v_status_ar||' ملاحظة الإدارة: '||v_note else v_status_ar end
      ),
      jsonb_build_object('application_id',p_application_id,'status',p_status::text,'href','/become-merchant'));

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'merchant_application_reviewed','merchant_application',p_application_id,
      jsonb_build_object('status',p_status::text,'has_note',v_note<>''));
end;
$$;
revoke all on function public.review_merchant_application(uuid,public.merchant_application_status,text) from public,anon;
grant execute on function public.review_merchant_application(uuid,public.merchant_application_status,text) to authenticated;

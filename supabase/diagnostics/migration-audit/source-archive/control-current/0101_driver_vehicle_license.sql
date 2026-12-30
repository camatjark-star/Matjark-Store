begin;

alter table public.driver_documents
  drop constraint if exists driver_documents_document_type_check;
alter table public.driver_documents
  add constraint driver_documents_document_type_check
  check (document_type in ('profile_photo','national_id','driving_license','vehicle_license'));

create or replace function public.submit_driver_application(
  p_application_id uuid,
  p_full_name text,
  p_phone text,
  p_email text,
  p_governorate text,
  p_district text,
  p_home_address text,
  p_vehicle_type text,
  p_vehicle_model text,
  p_plate_number text,
  p_work_areas text[],
  p_documents jsonb,
  p_terms_accepted boolean
)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_user_id uuid := auth.uid();
  v_role public.user_role;
  v_status text;
  v_application_id uuid := p_application_id;
  v_version integer;
  v_doc jsonb;
  v_document_type text;
  v_path text;
  v_content_type text;
  v_size bigint;
  v_seen text[] := array[]::text[];
begin
  if v_user_id is null or not public.is_active_account() then raise exception 'Active account required' using errcode='42501'; end if;
  select p.role into v_role from public.profiles p where p.id = v_user_id;
  if v_role <> 'customer'::public.user_role then raise exception 'Only customer accounts may apply as drivers' using errcode='42501'; end if;
  if lower(btrim(p_email)) is distinct from lower(coalesce(auth.jwt()->>'email','')) then raise exception 'Application email must match the signed-in account' using errcode='42501'; end if;
  if p_terms_accepted is distinct from true then raise exception 'Terms acceptance required' using errcode='22023'; end if;
  if char_length(btrim(p_full_name)) not between 2 and 100 or char_length(regexp_replace(p_phone, '[^0-9]', '', 'g')) not between 8 and 15
    or char_length(btrim(p_email)) not between 3 and 320 or char_length(btrim(p_governorate)) not between 2 and 100
    or char_length(btrim(p_district)) not between 2 and 100 or char_length(btrim(p_home_address)) not between 5 and 400
    or p_vehicle_type not in ('motorcycle','car','van','bicycle','other')
    or char_length(btrim(p_vehicle_model)) not between 1 and 100 or char_length(btrim(p_plate_number)) not between 2 and 40 then
    raise exception 'Invalid driver application fields' using errcode='22023';
  end if;
  if jsonb_typeof(p_documents) <> 'array' or jsonb_array_length(p_documents) <> 4 then
    raise exception 'Four driver documents are required' using errcode='22023';
  end if;
  if cardinality(coalesce(p_work_areas,array[]::text[]))>20 or exists(
    select 1 from unnest(coalesce(p_work_areas,array[]::text[])) as areas(area) where char_length(btrim(areas.area)) not between 2 and 100
  ) then raise exception 'Invalid driver work areas' using errcode='22023'; end if;
  for v_doc in select value from jsonb_array_elements(p_documents) loop
    v_document_type := v_doc->>'document_type';
    v_path := v_doc->>'storage_path';
    v_content_type := v_doc->>'content_type';
    v_size := nullif(v_doc->>'file_size_bytes','')::bigint;
    if v_document_type not in ('profile_photo','national_id','driving_license','vehicle_license') or v_document_type = any(v_seen)
      or v_path not like v_user_id::text || '/' || v_application_id::text || '/%'
      or v_content_type not in ('image/jpeg','image/png','image/webp','application/pdf')
      or v_size not between 1 and 8388608
      or not exists (select 1 from storage.objects o where o.bucket_id='driver-documents' and o.name=v_path and o.owner_id=v_user_id::text
        and coalesce(nullif(o.metadata->>'size','')::bigint,0)=v_size
        and coalesce(o.metadata->>'mimetype','')=v_content_type) then
      raise exception 'Invalid driver document upload' using errcode='22023';
    end if;
    v_seen := array_append(v_seen, v_document_type);
  end loop;
  if not ('profile_photo' = any(v_seen) and 'national_id' = any(v_seen)
      and 'driving_license' = any(v_seen) and 'vehicle_license' = any(v_seen)) then
    raise exception 'Required driver documents are missing' using errcode='22023';
  end if;

  select a.status, a.submission_version into v_status, v_version
    from public.driver_applications a where a.id = v_application_id and a.applicant_id = v_user_id for update;
  if found then
    if v_status <> 'needs_info' then raise exception 'Application cannot be edited in this state' using errcode='42501'; end if;
    update public.driver_applications set
      full_name=btrim(p_full_name), phone=btrim(p_phone), email=lower(btrim(p_email)), governorate=btrim(p_governorate),
       district=btrim(p_district), home_address=btrim(p_home_address), vehicle_type=p_vehicle_type,
       vehicle_model=btrim(p_vehicle_model), plate_number=btrim(p_plate_number), work_areas=coalesce((select array_agg(distinct btrim(areas.area)) from unnest(coalesce(p_work_areas,array[]::text[])) as areas(area)),array[]::text[]),
      status='pending', review_note=null, reviewed_by=null, reviewed_at=null,
      terms_version='driver-application-v1', terms_accepted_at=now(), submission_version=v_version+1, updated_at=now()
      where id=v_application_id;
    delete from public.driver_documents where application_id=v_application_id;
  else
    insert into public.driver_applications(id,applicant_id,full_name,phone,email,governorate,district,home_address,
      vehicle_type,vehicle_model,plate_number,work_areas,terms_version,terms_accepted_at)
    values(v_application_id,v_user_id,btrim(p_full_name),btrim(p_phone),lower(btrim(p_email)),btrim(p_governorate),
      btrim(p_district),btrim(p_home_address),p_vehicle_type,btrim(p_vehicle_model),btrim(p_plate_number),
      coalesce((select array_agg(distinct btrim(areas.area)) from unnest(coalesce(p_work_areas,array[]::text[])) as areas(area)),array[]::text[]),'driver-application-v1',now());
    v_version := 1;
  end if;
  for v_doc in select value from jsonb_array_elements(p_documents) loop
    insert into public.driver_documents(application_id,applicant_id,document_type,storage_path,content_type,file_size_bytes)
      values(v_application_id,v_user_id,v_doc->>'document_type',v_doc->>'storage_path',v_doc->>'content_type',(v_doc->>'file_size_bytes')::bigint);
  end loop;

  insert into public.notifications(user_id,title,body,category,recipient_role,required_permission,dedupe_key,data)
    select p.id, jsonb_build_object('ar','طلب انضمام سائق جديد','en','New driver application'),
      jsonb_build_object('ar','وصل طلب انضمام جديد لمراجعته.','en','A driver application is ready for review.'),
      'admin_system','admin'::public.user_role,'drivers.manage',
      'driver-application:' || v_application_id::text || ':' || v_version::text,
      jsonb_build_object('href','/admin/drivers/' || v_application_id::text,'application_id',v_application_id)
    from public.profiles p where p.role in ('admin'::public.user_role,'super_admin'::public.user_role) and p.is_active
      and public.has_staff_permission_for_profile(p.id,'drivers.manage')
    on conflict(user_id,dedupe_key) where dedupe_key is not null do nothing;
  return v_application_id;
end;
$$;

revoke all on function public.submit_driver_application(uuid,text,text,text,text,text,text,text,text,text,text[],jsonb,boolean) from public,anon;
grant execute on function public.submit_driver_application(uuid,text,text,text,text,text,text,text,text,text,text[],jsonb,boolean) to authenticated;

commit;

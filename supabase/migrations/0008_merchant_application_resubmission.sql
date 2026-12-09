create or replace function public.resubmit_merchant_application(
  p_application_id uuid,
  p_owner_name text,
  p_phone text,
  p_email text,
  p_address text,
  p_city text,
  p_region text,
  p_store_name text,
  p_description text,
  p_commercial_register text,
  p_tax_number text,
  p_logo_url text,
  p_cover_url text,
  p_national_id_front_path text,
  p_national_id_back_path text,
  p_documents jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := auth.uid();
begin
  if v_owner is null then raise exception 'Authentication required'; end if;
  if nullif(trim(p_owner_name),'') is null or nullif(trim(p_phone),'') is null
     or nullif(trim(p_store_name),'') is null or nullif(trim(p_address),'') is null
     or nullif(trim(p_commercial_register),'') is null or nullif(trim(p_tax_number),'') is null
     or nullif(trim(p_national_id_front_path),'') is null
     or nullif(trim(p_national_id_back_path),'') is null then
    raise exception 'Required application fields are missing';
  end if;
  update public.merchant_applications
  set owner_name=trim(p_owner_name),phone=trim(p_phone),email=trim(p_email),
      address=trim(p_address),city=trim(p_city),region=trim(p_region),
      store_name=trim(p_store_name),business_name=trim(p_store_name),
      description=coalesce(p_description,''),store_address=trim(p_address),contact_phone=trim(p_phone),
      commercial_register=trim(p_commercial_register),tax_number=trim(p_tax_number),
      logo_url=nullif(trim(p_logo_url),''),cover_url=nullif(trim(p_cover_url),''),
      national_id_front_path=trim(p_national_id_front_path),
      national_id_back_path=trim(p_national_id_back_path),documents=coalesce(p_documents,'[]'::jsonb),
      status='pending',reviewed_at=null,reviewed_by=null,review_note=null,submitted_at=now()
  where id=p_application_id and owner_id=v_owner and status='needs_changes';
  if not found then raise exception 'Application is not available for resubmission'; end if;
end;
$$;
revoke all on function public.resubmit_merchant_application(uuid,text,text,text,text,text,text,text,text,text,text,text,text,text,text,jsonb) from public,anon;
grant execute on function public.resubmit_merchant_application(uuid,text,text,text,text,text,text,text,text,text,text,text,text,text,text,jsonb) to authenticated;

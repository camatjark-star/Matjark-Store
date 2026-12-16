create or replace function public.get_public_platform_settings()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'app_name', coalesce((select value #>> '{}' from public.app_settings where key='general.app_name'), 'متجرك'),
    'description', coalesce((select value #>> '{}' from public.app_settings where key='general.description'), 'سوق يجمعك بالمتاجر المحلية في مكان واحد'),
    'logo_url', coalesce((select value #>> '{}' from public.app_settings where key='general.logo_url'), '/brand/logo-full.png'),
    'icon_url', coalesce((select value #>> '{}' from public.app_settings where key='general.icon_url'), '/icons/icon-192x192.png'),
    'seo', jsonb_build_object(
      'title', coalesce((select value #>> '{}' from public.app_settings where key='seo.title'), 'متجرك | Matjark'),
      'description', coalesce((select value #>> '{}' from public.app_settings where key='seo.description'), 'تسوق من المتاجر المحلية في مكان واحد'),
      'og_image', coalesce((select value #>> '{}' from public.app_settings where key='seo.og_image'), '/images/branding/social-preview.png'),
      'keywords', coalesce((select value #>> '{}' from public.app_settings where key='seo.keywords'), 'متاجر، منتجات، تسوق'),
      'indexing', coalesce((select (value #>> '{}')::boolean from public.app_settings where key='seo.indexing'), true)
    ),
    'contact', jsonb_build_object(
      'phone', coalesce((select value #>> '{}' from public.app_settings where key='contact.phone'), ''),
      'whatsapp', coalesce((select value #>> '{}' from public.app_settings where key='contact.whatsapp'), ''),
      'email', coalesce((select value #>> '{}' from public.app_settings where key='contact.email'), ''),
      'facebook', coalesce((select value #>> '{}' from public.app_settings where key='contact.facebook'), ''),
      'instagram', coalesce((select value #>> '{}' from public.app_settings where key='contact.instagram'), ''),
      'tiktok', coalesce((select value #>> '{}' from public.app_settings where key='contact.tiktok'), ''),
      'address', coalesce((select value #>> '{}' from public.app_settings where key='contact.address'), ''),
      'working_hours', coalesce((select value #>> '{}' from public.app_settings where key='contact.working_hours'), '')
    )
  );
$$;

revoke all on function public.get_public_platform_settings() from public;
grant execute on function public.get_public_platform_settings() to anon, authenticated;

-- Expose only the operator-managed public SEO fields; never expose the settings table itself.
create or replace function public.get_public_seo_settings()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'title', coalesce((select value #>> '{}' from public.app_settings where key='seo.title'), 'متجرك | Matjark'),
    'description', coalesce((select value #>> '{}' from public.app_settings where key='seo.description'), 'تسوق من المتاجر المحلية في مكان واحد'),
    'og_image', coalesce((select value #>> '{}' from public.app_settings where key='seo.og_image'), '/images/branding/social-preview.png'),
    'keywords', coalesce((select value #>> '{}' from public.app_settings where key='seo.keywords'), 'متاجر، منتجات، تسوق'),
    'indexing', coalesce((select (value #>> '{}')::boolean from public.app_settings where key='seo.indexing'), true)
  );
$$;

revoke all on function public.get_public_seo_settings() from public;
grant execute on function public.get_public_seo_settings() to anon, authenticated;

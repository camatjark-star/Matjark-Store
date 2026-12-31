const SUPPLIER_IMAGE_HOSTS = new Set(["safka.fra1.cdn.digitaloceanspaces.com"]);

export function resolvePublicProductImageSource(imageUrl: string, configuredSupabaseUrl: string): string | null {
  try {
    const source = new URL(imageUrl);
    const supabase = new URL(configuredSupabaseUrl);
    const sameOriginPublicProductMedia = source.origin === supabase.origin
      && source.pathname.startsWith("/storage/v1/object/public/product-media/")
      && !source.searchParams.has("token");
    if (sameOriginPublicProductMedia) return `${source.origin}${source.pathname}`;

    const approvedSupplierImage = source.protocol === "https:"
      && !source.username
      && !source.password
      && !source.port
      && SUPPLIER_IMAGE_HOSTS.has(source.hostname.toLowerCase())
      && source.pathname.startsWith("/media/");
    if (!approvedSupplierImage) return null;

    source.hash = "";
    return source.toString();
  } catch {
    return null;
  }
}

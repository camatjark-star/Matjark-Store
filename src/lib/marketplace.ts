import { displayText } from "@/lib/localization";
import { formatCurrency } from "@/i18n";
import type { InventoryMode } from "@/lib/inventory";

export type Localized = string | Record<string, string> | null;
export type ProductVariant = {
  id: string;
  name: Localized;
  price_delta: number;
  is_available: boolean;
  is_default: boolean;
  sort_order: number;
};
export type Product = {
  id: string;
  slug: string | null;
  name: Localized;
  description: Localized;
  images: unknown;
  price: number;
  discount_price: number | null;
  in_stock: boolean;
  is_available: boolean;
  specifications?: unknown;
  category_id?: string | null;
  is_featured?: boolean;
  vendor_id: string | null;
  local_store_id?: string | null;
  catalog_scope?: "local" | "global";
  global_eta_days_min?: number | null;
  global_eta_days_max?: number | null;
  global_return_policy?: unknown;
  created_at: string;
  variants?: ProductVariant[];
  vendor?: { business_name: string; status?: string; is_open?: boolean; inventory_mode?: InventoryMode } | { business_name: string; status?: string; is_open?: boolean; inventory_mode?: InventoryMode }[] | null;
  local_store?: { name?: Localized; status?: string } | { name?: Localized; status?: string }[] | null;
};
export type Category = { id: string; name: Localized; slug: string; image_url: string | null };
export type Banner = { id: string; title: Localized; image_desktop: string; image_mobile: string | null; target_url: string | null; display_duration_seconds?: number };

export function localized(value: Localized, locale = "ar") {
  if (typeof value === "string") return displayText(value);
  return displayText(value?.[locale] ?? value?.en ?? Object.values(value ?? {})[0] ?? "");
}

export function productImage(images: unknown) {
  if (!Array.isArray(images)) return null;
  const first = images.find((item) => typeof item === "string" && item.length > 0);
  return typeof first === "string" ? safeRemoteImage(first) : null;
}

export function safeRemoteImage(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    const trustedHost = url.hostname.endsWith(".supabase.co")
      || url.hostname === "safka.fra1.cdn.digitaloceanspaces.com";
    if (url.protocol === "https:" && !url.username && !url.password && trustedHost) return value;
    if (process.env.NODE_ENV !== "production" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) && ["http:", "https:"].includes(url.protocol)) return value;
    return null;
  }
  catch { return null; }
}

export function vendorName(vendor: Product["vendor"]) {
  const name = Array.isArray(vendor) ? vendor[0]?.business_name : vendor?.business_name;
  return displayText(name);
}

export function productStoreName(product: Pick<Product, "vendor" | "local_store">) {
  const vendor = Array.isArray(product.vendor) ? product.vendor[0] : product.vendor;
  const localStore = Array.isArray(product.local_store) ? product.local_store[0] : product.local_store;
  return vendor?.business_name ? displayText(vendor.business_name) : localized(localStore?.name ?? null) || "منتجات محلية";
}

export function formatPrice(price: number, currency = "EGP", locale: "ar" | "en" = "ar") {
  return formatCurrency(price, currency, { locale });
}

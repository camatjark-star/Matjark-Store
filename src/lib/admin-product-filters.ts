export type AdminProductState = "all" | "available" | "hidden" | "featured";

export type AdminProductRow = {
  id: string;
  vendor_id: string;
  name: unknown;
  price: number;
  is_available: boolean;
  is_featured: boolean;
  created_at: string;
  vendor: { business_name: string } | { business_name: string }[] | null;
  variants?: { id: string; is_available: boolean }[];
};

export function normalizeAdminProductFilters(q: unknown, state: unknown, page: unknown) {
  const search = typeof q === "string" ? q.trim().slice(0, 80).replace(/[%,()]/g, " ") : "";
  const selectedState: AdminProductState =
    state === "all" || state === "available" || state === "hidden" || state === "featured" ? state : "all";
  const selectedPage = Math.max(1, Math.min(1000, Math.trunc(Number(page) || 1)));
  return { q: search, state: selectedState, page: selectedPage };
}

export const ADMIN_PRODUCT_PAGE_SIZE = 30;

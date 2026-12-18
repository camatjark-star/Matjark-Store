import "server-only";

import { createClient } from "@/lib/supabase/server";
import { ADMIN_PRODUCT_PAGE_SIZE, type AdminProductRow, type AdminProductState } from "@/lib/admin-product-filters";

type AdminDatabase = Awaited<ReturnType<typeof createClient>>;

export async function getAdminProducts(
  db: AdminDatabase,
  filters: { q: string; state: AdminProductState; page: number },
) {
  let query = db.from("products")
    .select("id,vendor_id,name,price,is_available,is_featured,created_at,vendor:vendors(business_name),variants:product_variants(id,is_available)", { count: "exact" })
    .order("created_at", { ascending: false });
  if (filters.q) query = query.ilike("name->>ar", `%${filters.q}%`);
  if (filters.state === "available") query = query.eq("is_available", true);
  if (filters.state === "hidden") query = query.eq("is_available", false);
  if (filters.state === "featured") query = query.eq("is_featured", true);

  const { data, error, count } = await query.range(
    (filters.page - 1) * ADMIN_PRODUCT_PAGE_SIZE,
    filters.page * ADMIN_PRODUCT_PAGE_SIZE - 1,
  );
  return {
    rows: (data ?? []) as unknown as AdminProductRow[],
    count: count ?? 0,
    error,
  };
}

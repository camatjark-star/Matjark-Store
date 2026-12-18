"use server";

import { requireAdminPermission } from "@/lib/auth";
import { getAdminProducts } from "@/lib/admin-products";
import { normalizeAdminProductFilters } from "@/lib/admin-product-filters";

export async function filterAdminProducts(q: string, state: string, page: number) {
  const { db } = await requireAdminPermission("catalog.manage", "/admin/products");
  const filters = normalizeAdminProductFilters(q, state, page);
  const result = await getAdminProducts(db, filters);
  if (result.error) {
    console.error("Admin product filtering failed", { code: result.error.code, message: result.error.message });
    return { ok: false as const };
  }
  return { ok: true as const, rows: result.rows, count: result.count, page: filters.page };
}

import { Suspense } from "react";
import { requireAdminPermission } from "@/lib/auth";
import { displayText } from "@/lib/localization";
import { StoresManagement, type StoreRow, type StoreStats } from "@/components/admin/stores-management";

export const dynamic = "force-dynamic";

export default async function AdminStoresPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; sort?: string; page?: string; size?: string; deleted?: string; error?: string }> }) {
  const { db, profile } = await requireAdminPermission("stores.manage");
  const params = await searchParams;
  const q = (params.q ?? "").trim().slice(0, 80).replace(/[^\p{L}\p{N}@.+\-_ ]/gu, " ").trim().toLocaleLowerCase();
  const status = (params.status ?? "").trim();
  const sort = ["created_at", "business_name", "status"].includes(params.sort ?? "") ? params.sort! : "created_at";
  const pageSize = Math.min(50, Math.max(10, Number(params.size) || 20));
  const page = Math.max(1, Number(params.page) || 1);

  const [{ data: allStores, error }, { data: summaries }] = await Promise.all([
    db.from("vendors").select("id,slug,business_name,owner_name,owner_id,status,is_open,logo_url,created_at,updated_at,owner:profiles!vendors_owner_id_fkey(id,email,phone,full_name),category_links:vendor_categories(category:categories(name))").order(sort, { ascending: sort === "business_name" }).limit(1000),
    db.rpc("get_admin_vendor_summary"),
  ]);

  const profileMap = new Map((allStores ?? []).flatMap((store) => {
    const owner = Array.isArray(store.owner) ? store.owner[0] : store.owner;
    return owner ? [[store.owner_id, owner] as const] : [];
  }));
  const categoryMap = new Map<string, string[]>();
  for (const store of allStores ?? []) {
    for (const link of store.category_links ?? []) {
      const category = Array.isArray(link.category) ? link.category[0] : link.category;
      const name = category?.name;
      const label = typeof name === "string" ? displayText(name) : name && typeof name === "object" ? displayText(String((name as Record<string, unknown>).ar ?? (name as Record<string, unknown>).en ?? "")) : "";
      if (label) categoryMap.set(store.id, [...(categoryMap.get(store.id) ?? []), label]);
    }
  }
  const stores = (allStores ?? []).filter((store) => !status || store.status === status);
  const filtered = q
    ? stores.filter((store) => {
      const owner = profileMap.get(store.owner_id);
      return [store.business_name, store.owner_name, store.owner_id, store.slug, owner?.full_name, owner?.email, owner?.phone]
        .some((value) => String(value ?? "").toLocaleLowerCase().includes(q));
    })
    : stores;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  type StoreSummary = { vendor_id: string; product_count: number; order_count: number; delivered_sales: number };
  const summaryRows = (summaries ?? []) as StoreSummary[];
  const summaryMap = new Map(summaryRows.map((summary) => [summary.vendor_id, summary]));

  const rows: StoreRow[] = paged.map((store) => {
    const owner = profileMap.get(store.owner_id);
    const summary = summaryMap.get(store.id);
    return {
      id: store.id,
      slug: store.slug,
      business_name: displayText(store.business_name),
      owner_name: displayText(store.owner_name),
      owner_id: store.owner_id,
      owner_email: owner?.email ?? "",
      owner_phone: owner?.phone ?? "",
      status: store.status,
      is_open: store.is_open,
      logo_url: store.logo_url,
      category_names: categoryMap.get(store.id) ?? [],
      product_count: Number(summary?.product_count ?? 0),
      order_count: Number(summary?.order_count ?? 0),
      created_at: store.created_at,
      updated_at: store.updated_at,
    };
  });

  const counts = (allStores ?? []).reduce((result, store) => {
    result.total++;
    if (store.status === "approved") result.approved++;
    if (store.status === "pending") result.pending++;
    if (store.status === "rejected") result.rejected++;
    if (store.status === "archived") result.archived++;
    if (store.status === "suspended") result.suspended++;
    if (store.is_open) result.open++;
    return result;
  }, { total: 0, approved: 0, pending: 0, rejected: 0, archived: 0, suspended: 0, open: 0 });
  const stats: StoreStats = {
    ...counts,
    products: summaryRows.reduce((sum: number, item) => sum + Number(item.product_count ?? 0), 0),
    orders: summaryRows.reduce((sum: number, item) => sum + Number(item.order_count ?? 0), 0),
  };

  const notice = params.deleted
    ? "deleted"
    : params.error === "delete_linked"
      ? "linked"
      : params.error === "delete_missing"
        ? "missing"
        : params.error === "delete_failed"
          ? "failed"
          : undefined;

  return error ? (
    <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">تعذر تحميل المتاجر. راجع الصلاحيات وترحيلات قاعدة البيانات.</p>
  ) : (
    <Suspense fallback={<div className="min-h-[24rem] animate-pulse rounded-2xl bg-[var(--surface)]" aria-label="جاري تحميل إدارة المتاجر" />}>
      <StoresManagement stores={rows} stats={stats} page={safePage} pageSize={pageSize} totalPages={totalPages} canDelete={profile.role === "super_admin"} notice={notice} />
    </Suspense>
  );
}

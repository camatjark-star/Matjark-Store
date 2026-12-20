"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { filterAdminProducts } from "@/app/admin/products/filter-action";
import { moderateProduct, setProductFeatured } from "@/app/actions";
import { AdminProductSelection, AdminProductSelectionCheckbox } from "@/components/admin/admin-product-bulk-actions";
import { DeleteAdminProductButton } from "@/components/admin/delete-product-button";
import { displayText } from "@/lib/localization";
import { formatPrice } from "@/lib/marketplace";
import { ADMIN_PRODUCT_PAGE_SIZE, normalizeAdminProductFilters, type AdminProductRow, type AdminProductState } from "@/lib/admin-product-filters";

function productLabel(name: unknown) {
  return displayText(typeof name === "string" ? name : name && typeof name === "object" ? String((name as Record<string, string>).ar || (name as Record<string, string>).en || "منتج") : "منتج");
}

function FeaturedProductButton({ isFeatured }: { isFeatured: boolean }) {
  const { pending } = useFormStatus();
  return <button disabled={pending} aria-busy={pending} name="is_featured" value={isFeatured ? "false" : "true"} className={`min-h-10 w-full rounded-lg border px-3 py-2 text-xs font-bold disabled:opacity-60 sm:w-auto ${isFeatured ? "border-[#688d2e] text-[#527424]" : "border-[var(--line)]"}`}>
    {pending ? "جارٍ التحديث..." : isFeatured ? "إزالة من المميزة" : "تمييز"}
  </button>;
}

export function AdminProductsList({
  initialRows,
  initialCount,
  initialError,
  initialQuery,
  initialState,
  initialPage,
  isSuperAdmin,
}: {
  initialRows: AdminProductRow[];
  initialCount: number;
  initialError: boolean;
  initialQuery: string;
  initialState: AdminProductState;
  initialPage: number;
  isSuperAdmin: boolean;
}) {
  const [rows, setRows] = useState(initialRows);
  const [count, setCount] = useState(initialCount);
  const [query, setQuery] = useState(initialQuery);
  const [state, setState] = useState<AdminProductState>(initialState);
  const [page, setPage] = useState(initialPage);
  const [requestError, setRequestError] = useState(initialError);
  const [listRevision, setListRevision] = useState(0);
  const [pending, startTransition] = useTransition();
  const latestRequest = useRef(0);

  const loadProducts = useCallback((nextQuery: string, nextState: AdminProductState, nextPage: number, updateHistory = true) => {
    const requestId = ++latestRequest.current;
    const filters = normalizeAdminProductFilters(nextQuery, nextState, nextPage);
    setQuery(filters.q);
    setState(filters.state);
    setPage(filters.page);
    setRequestError(false);

    if (updateHistory) {
      const url = new URL(window.location.href);
      if (filters.q) url.searchParams.set("q", filters.q);
      else url.searchParams.delete("q");
      if (filters.state !== "all") url.searchParams.set("state", filters.state);
      else url.searchParams.delete("state");
      if (filters.page > 1) url.searchParams.set("page", String(filters.page));
      else url.searchParams.delete("page");
      window.history.pushState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    }

    startTransition(async () => {
      try {
        const result = await filterAdminProducts(filters.q, filters.state, filters.page);
        if (requestId !== latestRequest.current) return;
        if (!result.ok) {
          setRequestError(true);
          return;
        }
        setRows(result.rows);
        setCount(result.count);
        setPage(result.page);
        setListRevision((revision) => revision + 1);
      } catch (error) {
        console.error("Could not update admin product list", error);
        if (requestId === latestRequest.current) setRequestError(true);
      }
    });
  }, [startTransition]);

  useEffect(() => {
    function restoreFiltersFromHistory() {
      const params = new URLSearchParams(window.location.search);
      const filters = normalizeAdminProductFilters(params.get("q"), params.get("state"), params.get("page"));
      void loadProducts(filters.q, filters.state, filters.page, false);
    }

    window.addEventListener("popstate", restoreFiltersFromHistory);
    return () => window.removeEventListener("popstate", restoreFiltersFromHistory);
  }, [loadProducts]);

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadProducts(query, state, 1);
  }

  const pages = Math.max(1, Math.ceil(count / ADMIN_PRODUCT_PAGE_SIZE));

  return <section aria-busy={pending}>
    <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
      <form onSubmit={submitFilters} className="grid w-full gap-2 rounded-2xl border border-[var(--line)] p-3 sm:grid-cols-[1fr_12rem_auto]">
        <input name="q" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="بحث بالاسم" className="rounded-xl border border-[var(--line)] px-3 py-2.5 text-sm" disabled={pending}/>
        <select name="state" value={state} onChange={(event) => setState(event.target.value as AdminProductState)} className="rounded-xl border border-[var(--line)] px-3 py-2.5 text-sm" disabled={pending}>
          <option value="all">كل المنتجات</option>
          <option value="available">متاحة</option>
          <option value="hidden">مخفية</option>
          <option value="featured">المميزة</option>
        </select>
        <button disabled={pending} className="rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">{pending ? "جارٍ التطبيق..." : "تطبيق"}</button>
      </form>
      <span className="text-xs text-[var(--muted)]">{count.toLocaleString("ar-EG")} منتج</span>
    </div>
    {pending ? <p role="status" className="mt-3 text-sm text-[var(--muted)]">جارٍ تحديث النتائج...</p> : null}
    {requestError ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-4 text-sm">تعذر تحميل المنتجات.</p> : rows.length ? <AdminProductSelection key={listRevision} pageProductIds={rows.map((product) => product.id)} isSuperAdmin={isSuperAdmin}>
      <div className="mt-4 grid gap-2">{rows.map((product) => {
        const store = Array.isArray(product.vendor) ? product.vendor[0]?.business_name : product.vendor?.business_name;
        const activeOptions = product.variants?.filter((option) => option.is_available).length ?? 0;
        return <article key={product.id} className="grid min-w-0 gap-3 rounded-xl border border-[var(--line)] p-3 sm:flex sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <AdminProductSelectionCheckbox productId={product.id}/>
            <div className="min-w-0">
              <Link href={`/admin/products/${product.id}`} className="block break-words text-sm font-bold hover:text-[var(--brand-orange)]">{productLabel(product.name)}</Link>
              <p className="mt-1 text-xs text-[var(--muted)]">{displayText(store) || "متجر"} · {formatPrice(Number(product.price))}{activeOptions > 1 ? ` · ${activeOptions} خيارات أسعار` : ""}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <Link href={`/admin/products/${product.id}/edit`} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-bold">تعديل</Link>
            <form action={setProductFeatured}>
              <input type="hidden" name="product_id" value={product.id}/>
              <FeaturedProductButton isFeatured={product.is_featured}/>
            </form>
            <form action={moderateProduct}>
              <input type="hidden" name="product_id" value={product.id}/>
              <button name="is_available" value={product.is_available ? "false" : "true"} className="min-h-10 w-full rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-bold sm:w-auto">{product.is_available ? "إخفاء المنتج" : "إعادة النشر"}</button>
            </form>
            <DeleteAdminProductButton productId={product.id}/>
          </div>
        </article>;
      })}</div>
    </AdminProductSelection> : isSuperAdmin ? <AdminProductSelection key={listRevision} pageProductIds={[]} isSuperAdmin><p className="mt-5 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لا توجد منتجات تطابق البحث.</p></AdminProductSelection> : <p className="mt-5 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لا توجد منتجات تطابق البحث.</p>}
    <div className="mt-5 flex items-center justify-between text-sm">
      <span>{page} / {pages}</span>
      <div className="flex gap-2">
        <button type="button" disabled={pending || page <= 1} onClick={() => void loadProducts(query, state, page - 1)} className="rounded-lg border px-3 py-2 disabled:opacity-50">السابق</button>
        <button type="button" disabled={pending || page >= pages} onClick={() => void loadProducts(query, state, page + 1)} className="rounded-lg border px-3 py-2 disabled:opacity-50">التالي</button>
      </div>
    </div>
  </section>;
}

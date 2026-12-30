"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { Product } from "@/lib/marketplace";
import { PRODUCT_CARD_SELECT } from "@/lib/supabase/queries";
import { createClient } from "@/lib/supabase/browser";
import { PUBLISHED_VENDOR_STATUS } from "@/lib/storefront-visibility";
import { ProductCard } from "@/components/storefront/product-card";

type StoreCategoryOption = { id: string; label: string };

function normalizeQuery(value: string) {
  return value.trim().replace(/[%,()]/g, " ").slice(0, 80);
}

export function StoreProductFilter({
  storeId,
  unifiedLocalCatalog = false,
  categories,
  categoriesError,
  initialCategoryId,
  initialQuery,
  initialProducts,
  initialProductsError,
}: {
  storeId: string;
  unifiedLocalCatalog?: boolean;
  categories: StoreCategoryOption[];
  categoriesError: boolean;
  initialCategoryId: string;
  initialQuery: string;
  initialProducts: Product[];
  initialProductsError: boolean;
}) {
  const [selectedCategoryId, setSelectedCategoryId] = useState(initialCategoryId);
  const [query, setQuery] = useState(initialQuery);
  const [products, setProducts] = useState(initialProducts);
  const [pending, setPending] = useState(false);
  const [filterError, setFilterError] = useState(initialProductsError);
  const [hasMore, setHasMore] = useState(initialProducts.length === 24);
  const [loadingMore, setLoadingMore] = useState(false);
  const latestRequest = useRef(0);
  const paginationRequest = useRef(0);
  const paginationPending = useRef(false);
  const activeFilterController = useRef<AbortController | null>(null);
  const pageSize = 24;

  const applyFilters = useCallback(async (categoryId: string, searchTerm: string, updateHistory = true) => {
    activeFilterController.current?.abort();
    paginationRequest.current += 1;
    paginationPending.current = false;
    setLoadingMore(false);
    const controller = new AbortController();
    activeFilterController.current = controller;
    const requestId = ++latestRequest.current;
    const normalizedQuery = normalizeQuery(searchTerm);
    setSelectedCategoryId(categoryId);
    setQuery(normalizedQuery);
    setPending(true);
    setFilterError(false);

    if (unifiedLocalCatalog && !categoryId && !normalizedQuery) {
      setProducts([]);
      setHasMore(false);
      setPending(false);
      activeFilterController.current?.abort();
      return;
    }

    if (updateHistory) {
      const url = new URL(window.location.href);
      if (categoryId) url.searchParams.set("category", categoryId);
      else url.searchParams.delete("category");
      if (normalizedQuery) url.searchParams.set("q", normalizedQuery);
      else url.searchParams.delete("q");
      window.history.pushState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    }

    try {
      const db = createClient();
      let productQuery = db.from("products").select(PRODUCT_CARD_SELECT).abortSignal(controller.signal)
        .eq("vendor_id", storeId)
        .eq("is_available", true)
        .eq("vendor.status", PUBLISHED_VENDOR_STATUS)
        .order("created_at", { ascending: false })
        .range(0, pageSize - 1);
      if (categoryId) productQuery = productQuery.eq("vendor_product_category_id", categoryId);
      if (normalizedQuery) productQuery = productQuery.or(`name->>ar.ilike.%${normalizedQuery}%,name->>en.ilike.%${normalizedQuery}%`);

      const { data, error } = await productQuery;
      if (error) throw error;
      if (requestId === latestRequest.current) {
        const nextProducts = (data ?? []) as unknown as Product[];
        setProducts(nextProducts);
        setHasMore(nextProducts.length === pageSize);
      }
    } catch (error) {
      if (requestId !== latestRequest.current || controller.signal.aborted) return;
      console.error("Store product filtering failed", error);
      setFilterError(true);
    } finally {
      if (requestId === latestRequest.current) setPending(false);
    }
  }, [storeId, unifiedLocalCatalog]);

  useEffect(() => {
    function restoreFiltersFromHistory() {
      const params = new URLSearchParams(window.location.search);
      void applyFilters(params.get("category") ?? "", params.get("q") ?? "", false);
    }

    window.addEventListener("popstate", restoreFiltersFromHistory);
    return () => window.removeEventListener("popstate", restoreFiltersFromHistory);
  }, [applyFilters]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void applyFilters(selectedCategoryId, query);
  }

  async function loadMore() {
    if (paginationPending.current || pending || !hasMore) return;
    const filterRequestId = latestRequest.current;
    const pageRequestId = ++paginationRequest.current;
    paginationPending.current = true;
    setLoadingMore(true);
    try {
      const db = createClient();
      const from = products.length;
      let productQuery = db.from("products").select(PRODUCT_CARD_SELECT)
        .eq("vendor_id", storeId)
        .eq("is_available", true)
        .eq("vendor.status", PUBLISHED_VENDOR_STATUS)
        .order("created_at", { ascending: false })
        .range(from, from + pageSize - 1);
      if (selectedCategoryId) productQuery = productQuery.eq("vendor_product_category_id", selectedCategoryId);
      if (query.trim()) productQuery = productQuery.or(`name->>ar.ilike.%${normalizeQuery(query)}%,name->>en.ilike.%${normalizeQuery(query)}%`);
      const { data, error } = await productQuery;
      if (error) throw error;
      if (filterRequestId !== latestRequest.current || pageRequestId !== paginationRequest.current) return;
      const nextProducts = (data ?? []) as unknown as Product[];
      setProducts((current) => {
        const ids = new Set(current.map((product) => product.id));
        return [...current, ...nextProducts.filter((product) => !ids.has(product.id))];
      });
      setHasMore(nextProducts.length === pageSize);
    } catch (error) {
      if (filterRequestId !== latestRequest.current || pageRequestId !== paginationRequest.current) return;
      console.error("Could not load more store products", error);
      setFilterError(true);
    } finally {
      if (filterRequestId === latestRequest.current && pageRequestId === paginationRequest.current) {
        paginationPending.current = false;
        setLoadingMore(false);
      }
    }
  }

  const selectedCategory = categories.find((category) => category.id === selectedCategoryId);

  return <>
    <h2 className="mt-8 text-xl font-black">أقسام منتجات المتجر</h2>
    {categoriesError ? <p role="status" className="mt-3 text-sm text-[var(--muted)]">تعذر تحميل أقسام المتجر.</p> : categories.length ? <nav aria-label="أقسام منتجات المتجر" className="mt-3 flex flex-wrap gap-2">
      {!unifiedLocalCatalog ? <button type="button" aria-pressed={!selectedCategoryId} onClick={() => void applyFilters("", query)} className={`rounded-full border px-4 py-2 text-sm font-bold ${!selectedCategoryId ? "border-[var(--brand-green)] bg-[#eef5df]" : "border-[var(--line)]"}`}>كل المنتجات</button> : null}
      {categories.map((category) => {
        const active = selectedCategoryId === category.id;
        return <button key={category.id} type="button" aria-pressed={active} onClick={() => void applyFilters(category.id, query)} className={`rounded-full border px-4 py-2 text-sm font-bold ${active ? "border-[var(--brand-green)] bg-[#eef5df]" : "border-[var(--line)]"}`}>{category.label}</button>;
      })}
    </nav> : <p className="mt-2 text-sm text-[var(--muted)]">لا توجد أقسام داخلية لهذا المتجر.</p>}

    <h2 className="mt-8 text-xl font-black">{selectedCategory ? `منتجات ${selectedCategory.label}` : "منتجات المتجر"}</h2>
    <form onSubmit={submitSearch} className="mt-3 flex gap-2">
      <input name="q" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ابحث في منتجات المتجر" className="min-w-0 flex-1 rounded-xl border border-[var(--line)] px-3 py-3 text-sm"/>
      <button className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 text-sm font-bold text-white">{pending ? "جارٍ البحث..." : "بحث"}</button>
    </form>
    {pending ? <p role="status" className="mt-3 text-sm text-[var(--muted)]">جارٍ تطبيق الفلتر...</p> : null}
    {filterError ? <p role="alert" className="mt-4 text-sm text-[var(--muted)]">تعذر تحميل المنتجات.</p> : products.length ? <>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">{products.map((product) => <ProductCard key={product.id} product={product}/>)}</div>
      {hasMore ? <button type="button" onClick={() => void loadMore()} disabled={loadingMore || pending} className="mx-auto mt-8 block min-h-11 rounded-xl border border-[var(--line)] px-5 py-3 text-sm font-bold disabled:opacity-60">{loadingMore ? "جارٍ تحميل المزيد..." : "عرض المزيد"}</button> : null}
    </> : <p className="mt-4 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">{selectedCategory ? "لا توجد منتجات في هذا القسم حالياً." : "لا توجد منتجات في هذا المتجر حالياً."}</p>}
  </>;
}

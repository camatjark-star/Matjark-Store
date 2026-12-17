"use client";

import { createContext, useContext, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { bulkDeleteAdminProducts } from "@/app/actions";

type SelectionContextValue = {
  selected: Set<string>;
  toggle: (productId: string) => void;
};

const SelectionContext = createContext<SelectionContextValue | null>(null);

export function AdminProductSelection({
  children,
  pageProductIds,
  isSuperAdmin,
}: {
  children: ReactNode;
  pageProductIds: string[];
  isSuperAdmin: boolean;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const value = useMemo<SelectionContextValue>(() => ({
    selected,
    toggle: (productId) => setSelected((current) => {
      const next = new Set(current);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    }),
  }), [selected]);
  const selectedIds = [...selected];

  function togglePage(checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      for (const id of pageProductIds) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  function confirmSelected(event: FormEvent<HTMLFormElement>) {
    if (!window.confirm(`إزالة ${selectedIds.length} منتج محدد من التطبيق؟ المنتج المرتبط بطلبات أو كوبونات سيختفي من جميع القوائم مع بقاء سجله التاريخي.`)) {
      event.preventDefault();
    }
  }

  function confirmAll(event: FormEvent<HTMLFormElement>) {
    if (window.prompt("هذا الإجراء يستهدف جميع المنتجات في كل المتاجر. اكتب «إزالة جميع المنتجات» للتأكيد.") !== "إزالة جميع المنتجات") {
      event.preventDefault();
    }
  }

  if (!pageProductIds.length && !isSuperAdmin) return <>{children}</>;

  return (
    <SelectionContext.Provider value={value}>
      <section className="mt-4 rounded-2xl border border-[var(--line)] p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {pageProductIds.length ? (
            <label className="flex items-center gap-2 text-sm font-bold">
              <input
                type="checkbox"
                checked={pageProductIds.every((id) => selected.has(id))}
                onChange={(event) => togglePage(event.currentTarget.checked)}
              />
              تحديد منتجات الصفحة الحالية
            </label>
          ) : <span className="text-sm text-[var(--muted)]">لا توجد منتجات في هذه الصفحة.</span>}
          <div className="flex flex-wrap gap-2">
            {pageProductIds.length ? (
              <form action={bulkDeleteAdminProducts} onSubmit={confirmSelected}>
                {[...selected].map((id) => <input key={id} type="hidden" name="product_id" value={id} />)}
                <button
                  disabled={!selectedIds.length}
                  className="rounded-lg border border-red-200 px-3 py-2 text-sm font-bold text-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  حذف المحدد ({selectedIds.length})
                </button>
              </form>
            ) : null}
            {isSuperAdmin ? (
              <form action={bulkDeleteAdminProducts} onSubmit={confirmAll}>
                <input type="hidden" name="delete_all" value="true" />
                <button className="rounded-lg bg-red-700 px-3 py-2 text-sm font-bold text-white">
                  إزالة جميع المنتجات
                </button>
              </form>
            ) : null}
          </div>
        </div>
        <p className="mt-2 text-xs text-[var(--muted)]">
          المنتجات المرتبطة بطلبات أو كوبونات ستُزال من جميع القوائم مع الاحتفاظ بسجلاتها التاريخية.
        </p>
      </section>
      {children}
    </SelectionContext.Provider>
  );
}

export function AdminProductSelectionCheckbox({ productId }: { productId: string }) {
  const selection = useContext(SelectionContext);
  if (!selection) throw new Error("Admin product selection checkbox must be inside AdminProductSelection.");
  return (
    <input
      type="checkbox"
      aria-label="تحديد المنتج"
      checked={selection.selected.has(productId)}
      onChange={() => selection.toggle(productId)}
      className="h-4 w-4 shrink-0"
    />
  );
}

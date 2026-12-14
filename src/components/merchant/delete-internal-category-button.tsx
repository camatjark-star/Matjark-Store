"use client";

import { deleteMerchantInternalCategory } from "@/app/actions";
import { t } from "@/i18n";

export function DeleteInternalCategoryButton({ categoryId, productCount }: { categoryId: string; productCount: number }) {
  const confirmText = productCount > 0
    ? t("merchantCategory.confirmArchive", { values: { count: productCount } })
    : t("merchantCategory.confirmDelete");
  return <form action={deleteMerchantInternalCategory} onSubmit={(event) => {
    if (!window.confirm(confirmText)) event.preventDefault();
  }}>
    <input type="hidden" name="category_id" value={categoryId}/>
    <button className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700">{productCount > 0 ? t("merchantCategory.archive") : t("merchantCategory.delete")}</button>
  </form>;
}

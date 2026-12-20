"use client";

import { useFormStatus } from "react-dom";
import { Trash2 } from "lucide-react";

export function RemoveCartItemButton({ itemName }: { itemName: string }) {
  const { pending } = useFormStatus();

  return <button
    type="submit"
    disabled={pending}
    aria-label={`حذف ${itemName} من السلة`}
    aria-busy={pending}
    title={pending ? "جارٍ الحذف…" : "حذف من السلة"}
    onClick={(event) => {
      if (!window.confirm(`هل تريد حذف ${itemName} من السلة؟`)) event.preventDefault();
    }}
    className="grid h-11 w-11 place-items-center rounded-xl border border-red-200 bg-red-50 text-red-700 transition-colors hover:border-red-300 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:cursor-wait disabled:opacity-60"
  >
    <Trash2 size={19} aria-hidden="true" />
  </button>;
}

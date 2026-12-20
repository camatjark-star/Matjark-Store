"use client";

import { useFormStatus } from "react-dom";

export function MerchantProductAvailabilityButton({ isAvailable }: { isAvailable: boolean }) {
  const { pending } = useFormStatus();

  return <button
    type="submit"
    name="is_available"
    value={isAvailable ? "false" : "true"}
    disabled={pending}
    aria-busy={pending}
    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--line)] px-4 py-3 text-sm font-bold disabled:cursor-wait disabled:opacity-60"
  >
    {pending ? "جارٍ تحديث التوفر…" : isAvailable ? "إيقاف عرض المنتج" : "إعادة نشر المنتج"}
  </button>;
}

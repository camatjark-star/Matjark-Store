"use client";

import { useFormStatus } from "react-dom";

export function CouponSubmitButton() {
  const { pending } = useFormStatus();
  return <button
    type="submit"
    disabled={pending}
    aria-busy={pending}
    className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-bold disabled:cursor-wait disabled:opacity-60"
  >
    {pending ? "جارٍ التحقق…" : "تطبيق الكوبون"}
  </button>;
}

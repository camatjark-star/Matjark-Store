"use client";

import { useFormStatus } from "react-dom";

export function OrderStatusSubmitButton({ label, className }: { label: string; className: string }) {
  const { pending } = useFormStatus();

  return (
    <button type="submit" disabled={pending} aria-live="polite" className={`${className} disabled:cursor-wait disabled:opacity-60`}>
      {pending ? "جاري التحديث..." : label}
    </button>
  );
}

"use client";

import { useFormStatus } from "react-dom";

export function OrderStatusSubmitButton({ label, className, disabled = false }: { label: string; className: string; disabled?: boolean }) {
  const { pending } = useFormStatus();

  return (
    <button type="submit" disabled={pending || disabled} aria-live="polite" className={`${className} disabled:cursor-wait disabled:opacity-60`}>
      {pending ? "جاري التحديث..." : label}
    </button>
  );
}

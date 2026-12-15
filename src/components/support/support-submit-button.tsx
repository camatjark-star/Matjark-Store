"use client";

import { useFormStatus } from "react-dom";

export function SupportSubmitButton({
  idleLabel,
  pendingLabel = "جارٍ الإرسال…",
  className = "rounded-xl bg-[var(--brand-orange)] px-4 py-3 font-bold text-white sm:col-span-2",
}: {
  idleLabel: string;
  pendingLabel?: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`${className} disabled:cursor-not-allowed disabled:opacity-60`}>
      {pending ? pendingLabel : idleLabel}
    </button>
  );
}

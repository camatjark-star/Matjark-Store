"use client";

import { useFormStatus } from "react-dom";

export function BannerSubmitButton({
  label,
  uploadingLabel,
  disabled,
  className,
}: {
  label: string;
  uploadingLabel: string;
  disabled: boolean;
  className: string;
}) {
  const { pending } = useFormStatus();

  return (
    <button type="submit" disabled={pending || disabled} aria-live="polite" className={`${className} disabled:cursor-wait disabled:opacity-60`}>
      {pending ? "جارٍ حفظ البنر…" : disabled ? uploadingLabel : label}
    </button>
  );
}

"use client";

import { formatBannerDateTime } from "@/lib/banner-datetime";

export function BannerTimezoneOffsetField() {
  return <input type="hidden" name="timezone_offset_minutes" defaultValue="0"/>;
}

export function captureBannerTimezoneOffset(form: HTMLFormElement) {
  const offset = new Date().getTimezoneOffset();
  const field = form.elements.namedItem("timezone_offset_minutes");
  if (field instanceof HTMLInputElement) field.value = String(offset);

  for (const [dateFieldName, originalFieldName] of [
    ["starts_at", "original_starts_at"],
    ["ends_at", "original_ends_at"],
  ]) {
    const dateField = form.elements.namedItem(dateFieldName);
    const originalField = form.elements.namedItem(originalFieldName);
    if (!(dateField instanceof HTMLInputElement) || !(originalField instanceof HTMLInputElement) || !originalField.value) continue;
    if (dateField.value === formatBannerDateTime(originalField.value, 0)) {
      dateField.value = formatBannerDateTime(originalField.value, offset);
    }
  }
}

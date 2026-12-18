"use client";

import { useState } from "react";
import type { ProductPriceOption } from "@/lib/product-price-options";

export function PriceOptionsEditor({ initialOptions = [] }: { initialOptions?: ProductPriceOption[] }) {
  const [options, setOptions] = useState(initialOptions);
  const activeOptions = options.filter((option) => option.is_available);
  const duplicatePrices = activeOptions.map((option) => option.price).filter((price, index, prices) => prices.indexOf(price) !== index);

  function updateOption(index: number, patch: Partial<ProductPriceOption>) {
    setOptions((current) => current.map((option, optionIndex) => optionIndex === index ? { ...option, ...patch } : option));
  }

  function setAvailable(index: number, available: boolean) {
    setOptions((current) => {
      const next = current.map((option, optionIndex) => optionIndex === index
        ? { ...option, is_available: available, is_default: available && option.is_default }
        : option);
      const active = next.filter((option) => option.is_available);
      if (active.length && !active.some((option) => option.is_default)) {
        const firstActive = next.findIndex((option) => option.is_available);
        next[firstActive] = { ...next[firstActive], is_default: true };
      }
      return next;
    });
  }

  function setDefault(index: number) {
    setOptions((current) => current.map((option, optionIndex) => ({
      ...option,
      is_default: optionIndex === index && option.is_available,
    })));
  }

  function removeOption(index: number) {
    setOptions((current) => {
      const removedDefault = current[index]?.is_default;
      const next = current.filter((_, optionIndex) => optionIndex !== index)
        .map((option, sort_order) => ({ ...option, sort_order }));
      if (removedDefault && next.some((option) => option.is_available)) {
        const firstActive = next.findIndex((option) => option.is_available);
        next[firstActive] = { ...next[firstActive], is_default: true };
      }
      return next;
    });
  }

  function addOption() {
    setOptions((current) => current.length >= 50 ? current : [...current, {
      name: "",
      price: "",
      is_available: true,
      is_default: !current.some((option) => option.is_available && option.is_default),
      sort_order: current.length,
    }]);
  }

  return <section className="grid gap-3 rounded-xl border border-[var(--line)] p-4 sm:col-span-2">
    <input type="hidden" name="price_options_json" value={JSON.stringify(options)} />
    <div><h2 className="text-sm font-extrabold">خيارات الأسعار</h2><p className="mt-1 text-xs text-[var(--muted)]">أضف الخيارات التي تختلف أسعارها. سعر الخيار الافتراضي هو السعر الأساسي للمنتج؛ السعر الترويجي يُطبّق كخصم على كل خيار متاح.</p></div>
    {!options.length ? <p className="text-xs text-[var(--muted)]">لا توجد خيارات إضافية؛ سيباع المنتج بالسعر الأساسي فقط.</p> : null}
    {options.map((option, index) => <div key={option.id ?? index} className="grid gap-2 rounded-xl bg-[var(--surface)] p-3 sm:grid-cols-[minmax(120px,1fr)_140px_auto_auto_auto] sm:items-end">
      {option.id ? <input type="hidden" value={option.id} /> : null}
      <label className="grid gap-1 text-xs font-bold">اسم الخيار
        <input aria-label={`اسم خيار السعر ${index + 1}`} required maxLength={120} value={option.name} onChange={(event) => updateOption(index, { name: event.target.value })} className="min-h-10 rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-normal" />
      </label>
      <label className="grid gap-1 text-xs font-bold">السعر بالجنيه
        <input aria-label={`سعر الخيار ${option.name || index + 1}`} required type="number" min="0.01" step="0.01" value={option.price} onChange={(event) => updateOption(index, { price: event.target.value })} className="min-h-10 rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-normal" />
      </label>
      <label className="flex min-h-10 items-center gap-2 text-xs font-bold"><input type="radio" name="default_price_option" checked={option.is_default} disabled={!option.is_available} onChange={() => setDefault(index)} />السعر الافتراضي</label>
      <label className="flex min-h-10 items-center gap-2 text-xs font-bold"><input type="checkbox" checked={option.is_available} onChange={(event) => setAvailable(index, event.target.checked)} />متاح للبيع</label>
      <button type="button" onClick={() => removeOption(index)} className="min-h-10 rounded-lg border border-red-200 px-3 text-xs font-bold text-red-700">حذف</button>
    </div>)}
    {duplicatePrices.length ? <p role="alert" className="text-xs font-bold text-amber-800">تنبيه: بعض الخيارات لها السعر نفسه. تأكد أن أسماءها تميزها للعميل.</p> : null}
    <button type="button" disabled={options.length >= 50} onClick={addOption} className="min-h-10 justify-self-start rounded-lg border border-[var(--line)] px-4 text-xs font-bold disabled:opacity-50">+ إضافة خيار سعر</button>
  </section>;
}

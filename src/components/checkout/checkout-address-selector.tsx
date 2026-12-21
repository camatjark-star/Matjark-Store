"use client";

import { useState } from "react";

type CheckoutAddress = {
  id: string;
  label: string;
  line1: string;
  city: string;
  phone: string | null;
  is_default: boolean;
};

export function CheckoutAddressSelector({
  addresses,
  fallbackPhone,
  selectedAddressId,
  onAddressChange,
}: {
  addresses: CheckoutAddress[];
  fallbackPhone: string;
  selectedAddressId: string;
  onAddressChange: (addressId: string) => void;
}) {
  const initialAddress = addresses.find((address) => address.is_default) ?? addresses[0];
  const [phone, setPhone] = useState(initialAddress?.phone || fallbackPhone);

  return <>
    {addresses.length ? <div className="mt-3 grid gap-2">{addresses.map((address) => <label key={address.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] p-3">
      <input required type="radio" name="address_id" value={address.id} checked={selectedAddressId === address.id} onChange={() => {
        onAddressChange(address.id);
        setPhone(address.phone || fallbackPhone);
      }} className="mt-1 accent-[#f7941d]" />
      <span><b>{address.label}</b><span className="block text-sm text-[var(--muted)]">{address.line1}، {address.city}</span><span className="mt-1 block text-sm" dir="ltr">{address.phone || fallbackPhone || "لا يوجد رقم هاتف محفوظ"}</span></span>
    </label>)}</div> : <p className="mt-3 text-sm text-[var(--muted)]">أضف عنوانك ورقم التواصل لإتمام الطلب.</p>}
    {addresses.length ? <label className="mt-4 grid gap-1.5 text-sm font-bold">رقم التواصل لهذا العنوان
      <input name="customer_phone" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" required minLength={7} maxLength={24} value={phone} onChange={(event) => setPhone(event.currentTarget.value)} placeholder="مثال: 01012345678 أو +201012345678" className="rounded-xl border border-[var(--line)] p-3 text-left font-normal" />
      <span className="text-xs font-normal text-[var(--muted)]">يُملأ تلقائيًا من العنوان أو معلومات التواصل في حسابك، ويمكنك تحديثه.</span>
    </label> : null}
    {addresses.length ? <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 text-sm font-bold">
      <input type="checkbox" name="address_confirmed" required className="mt-0.5 h-4 w-4 accent-[#f7941d]" />
      <span>أؤكد أن عنوان التوصيل ورقم الهاتف أعلاه صحيحان وجاهزان للتسليم.</span>
    </label> : null}
  </>;
}

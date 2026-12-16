"use client";

import { useEffect, useState } from "react";
import { searchAdminStoreOwners } from "@/app/actions";

export type StoreOwner = { id: string; full_name: string | null; email: string; phone: string | null };

export function StoreOwnerPicker({ initialOwner, initialOwners, required = true, onOwnerChange }: {
  initialOwner?: StoreOwner | null;
  initialOwners: StoreOwner[];
  required?: boolean;
  onOwnerChange?: (owner: StoreOwner | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [owners, setOwners] = useState(initialOwners);
  const [selected, setSelected] = useState<StoreOwner | null>(initialOwner ?? null);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      const result = await searchAdminStoreOwners(query);
      if (!result.ok) {
        setError("تعذر البحث عن الحسابات. تحقق من صلاحية إدارة المتاجر.");
        return;
      }
      setError("");
      setOwners(result.owners as StoreOwner[]);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  return <div className="grid gap-2">
    <label className="grid gap-1 text-sm font-bold">
      {initialOwner ? "ابحث عن مالك جديد بالاسم أو البريد أو الهاتف" : "ابحث عن حساب المالك بالاسم أو البريد أو الهاتف"}
      <input value={query} onChange={(event) => setQuery(event.target.value)} type="search" maxLength={120}
        placeholder="اكتب الاسم أو البريد أو رقم الهاتف" className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/>
    </label>
    <select value={selected?.id ?? ""} onChange={(event) => {
      const owner = owners.find((item) => item.id === event.target.value) ?? null;
      setSelected(owner);
      onOwnerChange?.(owner);
    }}
      required={required} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal">
      <option value="">اختر حساب المالك</option>
      {selected && !owners.some((owner) => owner.id === selected.id) ? <option value={selected.id}>{selected.full_name || selected.email} · {selected.email}</option> : null}
      {owners.map((owner) => <option key={owner.id} value={owner.id}>{owner.full_name || owner.email} · {owner.email}</option>)}
    </select>
    <input type="hidden" name="owner_id" value={selected?.id ?? ""}/>
    {selected ? <p className="rounded-xl bg-[var(--surface)] p-3 text-xs leading-6">
      <span className="font-bold">الحساب المختار:</span> {selected.full_name || "بدون اسم"} · {selected.email}
      {selected.phone ? ` · ${selected.phone}` : " · لا يوجد هاتف مسجل"}
    </p> : null}
    {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
    {query && owners.length === 0 && !error ? <p className="text-xs text-[var(--muted)]">لا توجد حسابات تجار نشطة تطابق البحث.</p> : null}
  </div>;
}

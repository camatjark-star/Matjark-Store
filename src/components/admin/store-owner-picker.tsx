"use client";

import { useEffect, useRef, useState } from "react";
import { searchAdminStoreOwners } from "@/app/actions";

export type StoreOwner = { id: string; full_name: string | null; email: string; phone: string | null };

export function StoreOwnerPicker({ initialOwner, initialOwners, required = true, allowNewAccount = false, mode: controlledMode, resolvedOwner, onOwnerChange, onModeChange }: {
  initialOwner?: StoreOwner | null;
  initialOwners: StoreOwner[];
  required?: boolean;
  allowNewAccount?: boolean;
  mode?: "existing" | "new";
  resolvedOwner?: StoreOwner | null;
  onOwnerChange?: (owner: StoreOwner | null) => void;
  onModeChange?: (mode: "existing" | "new") => void;
}) {
  const [query, setQuery] = useState("");
  const [owners, setOwners] = useState(initialOwners);
  const [storedSelected, setStoredSelected] = useState<StoreOwner | null>(initialOwner ?? null);
  const [storedMode, setStoredMode] = useState<"existing" | "new">("existing");
  const mode = allowNewAccount ? controlledMode ?? storedMode : "existing";
  const selected = mode === "new" ? null : storedSelected ?? resolvedOwner;
  const [error, setError] = useState("");
  const searchRequest = useRef(0);

  function changeMode(nextMode: "existing" | "new") {
    setStoredMode(nextMode);
    onModeChange?.(nextMode);
  }

  useEffect(() => {
    if (allowNewAccount && mode === "new") return;
    const requestId = ++searchRequest.current;
    void (async () => {
      const result = await searchAdminStoreOwners(query);
      if (requestId !== searchRequest.current) return;
      if (!result.ok) {
        setError("تعذر البحث عن الحسابات. تحقق من صلاحية إدارة المتاجر.");
        return;
      }
      setError("");
      setOwners(result.owners as StoreOwner[]);
    })();
  }, [allowNewAccount, mode, query]);

  return <div className="grid gap-2">
    {allowNewAccount ? (
      <div className="flex flex-wrap gap-2" role="group" aria-label="طريقة تحديد مالك المتجر">
        <button type="button" aria-pressed={mode === "existing"} onClick={() => {
          changeMode("existing");
        }} className={`rounded-lg border px-3 py-2 text-xs font-bold ${mode === "existing" ? "border-[var(--ink)] bg-[var(--ink)] text-white" : "border-[var(--line)]"}`}>
          اختيار حساب موجود
        </button>
        <button type="button" aria-pressed={mode === "new"} onClick={() => {
          changeMode("new");
          setStoredSelected(null);
          onOwnerChange?.(null);
        }} className={`rounded-lg border px-3 py-2 text-xs font-bold ${mode === "new" ? "border-[var(--ink)] bg-[var(--ink)] text-white" : "border-[var(--line)]"}`}>
          إنشاء حساب جديد بالبريد
        </button>
      </div>
    ) : null}
    {mode === "existing" ? <>
      <label className="grid gap-1 text-sm font-bold">
        {initialOwner ? "ابحث عن مالك جديد بالاسم أو البريد أو الهاتف" : "ابحث عن حساب المالك بالاسم أو البريد أو الهاتف"}
        <input value={query} onChange={(event) => setQuery(event.target.value)} type="search" maxLength={120}
          placeholder="اكتب الاسم أو البريد أو رقم الهاتف" className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal"/>
      </label>
      <select value={selected?.id ?? ""} onChange={(event) => {
        const owner = owners.find((item) => item.id === event.target.value) ?? null;
        setStoredSelected(owner);
        onOwnerChange?.(owner);
      }}
        required={required} className="rounded-xl border border-[var(--line)] px-3 py-3 font-normal">
        <option value="">اختر حساب المالك</option>
        {selected && !owners.some((owner) => owner.id === selected.id) ? <option value={selected.id}>{selected.full_name || selected.email} · {selected.email}</option> : null}
        {owners.map((owner) => <option key={owner.id} value={owner.id}>{owner.full_name || owner.email} · {owner.email}</option>)}
      </select>
    </> : (
      <p className="rounded-xl bg-[var(--surface)] p-3 text-xs leading-6">
        أدخل اسم المالك والبريد الإلكتروني في بيانات المتجر. سيُنشأ حساب تاجر جديد وتُرسل إليه دعوة لتفعيل الحساب.
      </p>
    )}
    <input type="hidden" name="owner_id" value={selected?.id ?? ""}/>
    {mode === "existing" && selected ? <p className="rounded-xl bg-[var(--surface)] p-3 text-xs leading-6">
      <span className="font-bold">الحساب المختار:</span> {selected.full_name || "بدون اسم"} · {selected.email}
      {selected.phone ? ` · ${selected.phone}` : " · لا يوجد هاتف مسجل"}
    </p> : null}
    {mode === "existing" && error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
    {mode === "existing" && query && owners.length === 0 && !error ? <p className="text-xs text-[var(--muted)]">لا توجد حسابات تجار نشطة تطابق البحث.</p> : null}
  </div>;
}

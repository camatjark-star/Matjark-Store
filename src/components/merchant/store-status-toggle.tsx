"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setMerchantStoreOpen } from "@/app/actions";

export function StoreStatusToggle({ initialIsOpen }: { initialIsOpen: boolean }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(initialIsOpen);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const pendingRef = useRef(false);

  function toggle() {
    if (pendingRef.current) return;
    pendingRef.current = true;
    const previousIsOpen = isOpen;
    const desiredIsOpen = !isOpen;
    setIsOpen(desiredIsOpen);
    const formData = new FormData();
    formData.set("is_open", String(desiredIsOpen));
    setMessage("");
    startTransition(async () => {
      try {
        const result = await setMerchantStoreOpen(formData);
        if (!result.ok || result.isOpen === undefined) {
          setIsOpen(previousIsOpen);
          setMessage("تعذر تحديث حالة المتجر. عادت الحالة السابقة؛ حاول مرة أخرى.");
          return;
        }
        setIsOpen(result.isOpen);
        setMessage(result.isOpen ? "المتجر مفتوح الآن للعملاء." : "تم إغلاق المتجر عن استقبال الطلبات.");
        router.refresh();
      } catch (error) {
        setIsOpen(previousIsOpen);
        setMessage("تعذر الاتصال بالخادم. عادت الحالة السابقة؛ حاول مرة أخرى.");
        console.error("Could not update merchant store status", error);
      } finally {
        pendingRef.current = false;
      }
    });
  }

  return <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-4">
    <div>
      <h2 className="font-black">حالة المتجر</h2>
      <p role="status" aria-live="polite" className="mt-1 text-sm text-[var(--muted)]">
        {isOpen ? "المتجر مفتوح ويستقبل الطلبات." : "المتجر مغلق مؤقتاً ولا يستقبل الطلبات."}
      </p>
      {message ? <p role="status" className="mt-1 text-xs text-[var(--muted)]">{message}</p> : null}
    </div>
    <button type="button" onClick={toggle} disabled={pending} aria-busy={pending}
      className={`min-w-32 rounded-xl px-4 py-2.5 text-sm font-bold text-white transition disabled:cursor-wait disabled:opacity-60 ${isOpen ? "bg-red-600 hover:bg-red-700" : "bg-[var(--brand-green)] hover:brightness-95"}`}>
      {pending ? "جارٍ التأكيد…" : isOpen ? "إغلاق المتجر" : "فتح المتجر"}
    </button>
  </section>;
}

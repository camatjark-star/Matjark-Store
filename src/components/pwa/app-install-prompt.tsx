"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

type InstallChoice = { outcome: "accepted" | "dismissed"; platform: string };
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<InstallChoice>;
};

export function AppInstallPrompt() {
  const pathname = usePathname();
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const isIos = typeof navigator !== "undefined" && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
  const isIosSafari = typeof navigator !== "undefined" && isIos && /Safari/.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent);
  const [showInstructions, setShowInstructions] = useState(false);
  const [message, setMessage] = useState("");
  const embeddedInvoice = /^\/(admin|merchant)\/orders\/[^/]+\/invoice$/.test(pathname) || (pathname.startsWith("/account/orders/") && pathname.endsWith("/invoice/preview"));
  const hiddenArea = embeddedInvoice || pathname.startsWith("/admin") || pathname.startsWith("/merchant") || pathname.startsWith("/login") || pathname.startsWith("/register");

  useEffect(() => {
    if (hiddenArea) return;
    const standalone = window.matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    if (standalone || localStorage.getItem("matjark-app-installed") === "1") return;

    const onBeforeInstall = (event: Event) => {
      if (localStorage.getItem("matjark-install-dismissed") === "1") return;
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
      setVisible(true);
    };
    const onInstalled = () => {
      localStorage.setItem("matjark-app-installed", "1");
      setInstallEvent(null);
      setVisible(false);
      setMessage("تم تثبيت التطبيق على جهازك.");
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    const timer = isIosSafari && localStorage.getItem("matjark-install-dismissed") !== "1"
      ? window.setTimeout(() => setVisible(true), 4500)
      : undefined;
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [hiddenArea, isIosSafari]);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 4000);
    return () => window.clearTimeout(timer);
  }, [message]);

  async function install() {
    if (!installEvent) {
      if (isIosSafari) setShowInstructions(true);
      return;
    }
    setInstallEvent(null);
    try {
      await installEvent.prompt();
      const choice = await installEvent.userChoice;
      if (choice.outcome === "accepted") {
        setMessage("تم قبول تثبيت متجرك. أكمل الخطوة التي يعرضها جهازك.");
        setVisible(false);
      } else {
        setVisible(false);
        localStorage.setItem("matjark-install-dismissed", "1");
      }
    } catch {
      setMessage("تعذر بدء التثبيت. أعد تحميل الصفحة وحاول مرة أخرى.");
      setVisible(false);
    }
  }

  function dismiss() {
    setVisible(false);
    setShowInstructions(false);
    localStorage.setItem("matjark-install-dismissed", "1");
  }

  if (hiddenArea) return null;
  if (message) return <div role="status" className="fixed bottom-4 left-4 right-4 z-[90] mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-[#282a2d] p-4 text-sm font-bold text-white shadow-xl">{message}<button type="button" onClick={() => setMessage("")} aria-label="إغلاق" className="mr-auto rounded-lg p-1 hover:bg-white/10"><X size={18}/></button></div>;
  if (!visible) return null;

  return <aside dir="rtl" aria-label="تثبيت تطبيق متجرك" className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] left-3 right-3 z-[90] mx-auto max-w-lg rounded-2xl border border-[var(--line)] bg-white p-4 shadow-[0_12px_45px_rgba(25,31,38,.18)] md:bottom-5">
    <div className="flex items-start gap-3">
      <Image src="/images/branding/install-app.png" alt="" width={48} height={48} className="h-12 w-12 rounded-xl" />
      <div className="min-w-0 flex-1"><p className="font-extrabold text-[var(--ink)]">نزّل تطبيق متجرك</p><p className="mt-1 text-xs leading-5 text-[var(--muted)]">ثبّت المتجر على جهازك للوصول إليه بسرعة.</p></div>
      <button type="button" onClick={dismiss} aria-label="إغلاق إشعار التثبيت" className="-mt-1 -ml-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface)]"><X size={18}/></button>
    </div>
    {showInstructions ? <div className="mt-3 rounded-xl bg-[var(--surface)] p-3 text-xs leading-6 text-[var(--ink)]">اضغط زر المشاركة <Share className="mx-1 inline" size={15}/> في Safari، ثم اختر «إضافة إلى الشاشة الرئيسية».</div> : null}
    <div className="mt-3 flex items-center justify-end gap-2"><button type="button" onClick={dismiss} className="rounded-xl px-3 py-2 text-xs font-bold text-[var(--muted)]">لاحقاً</button><button type="button" onClick={install} className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 text-sm font-extrabold text-white"><Download size={17}/>{installEvent ? "تثبيت التطبيق" : showInstructions ? "حسناً" : "طريقة التثبيت"}</button></div>
  </aside>;
}

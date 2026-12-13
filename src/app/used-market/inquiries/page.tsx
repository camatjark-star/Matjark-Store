import type { Metadata } from "next";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { t } from "@/i18n";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "استفسارات سوق المستعمل", robots: { index: false, follow: false } };

export default async function UsedMarketInquiriesPage() {
  const { db, user } = await requireUser("/used-market/inquiries");
  const { data: threads, error } = await db.from("used_listing_inquiries").select("id,listing_id,seller_id,buyer_id,status,updated_at").or(`seller_id.eq.${user.id},buyer_id.eq.${user.id}`).order("updated_at", { ascending: false }).limit(100);
  const items = await Promise.all((threads ?? []).map(async (thread) => {
    const { data } = await db.rpc("get_used_listing_inquiry_details", { p_inquiry_id: thread.id }).maybeSingle();
    const detail = data as { listing_title: string; seller_name: string | null; buyer_name: string | null } | null;
    return { ...thread, listingTitle: detail?.listing_title, sellerName: detail?.seller_name, buyerName: detail?.buyer_name };
  }));
  return <main dir="rtl" className="mx-auto max-w-4xl px-4 py-7 sm:px-6 lg:px-8">
    <Link href="/used-market/my-listings" className="text-xs font-bold text-[var(--brand-orange)]">{t("usedMarket.myListings")}</Link><h1 className="mt-2 text-2xl font-black">{t("usedMarket.inquiries")}</h1>
    {error ? <p role="alert" className="mt-5 rounded-xl bg-orange-50 p-4 text-sm">{t("errors.operationFailed")}</p> : items.length ? <div className="mt-5 grid gap-3">{items.map((thread) => {
      const otherName = thread.seller_id === user.id ? thread.buyerName : thread.sellerName;
      return <Link key={thread.id} href={`/used-market/inquiries/${thread.id}`} className="flex min-h-20 items-center gap-3 rounded-2xl border border-[var(--line)] bg-white p-4 hover:border-[#f3cb9d]"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#fff1df] text-[var(--brand-orange)]"><MessageCircle size={19} /></span><span className="min-w-0 flex-1"><span className="block truncate font-extrabold">{thread.listingTitle || t("usedMarket.title")}</span><span className="mt-1 block text-xs text-[var(--muted)]">{otherName || t("usedMarket.sellerNameUnavailable")} · {thread.seller_id === user.id ? t("usedMarket.seller") : t("usedMarket.buyer")}</span></span><span className="text-[10px] text-[var(--muted)]">{new Date(thread.updated_at).toLocaleDateString("ar-EG")}</span></Link>;
    })}</div> : <p className="mt-5 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">{t("usedMarket.noInquiries")}</p>}
  </main>;
}

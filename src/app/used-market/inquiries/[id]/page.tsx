import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { t } from "@/i18n";
import { MessageComposer } from "@/components/used-market/message-composer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "محادثة سوق المستعمل", robots: { index: false, follow: false } };

export default async function UsedMarketInquiryThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db, user } = await requireUser(`/used-market/inquiries/${id}`);
  const [{ data: rawDetails }, { data: messages, error }] = await Promise.all([
    db.rpc("get_used_listing_inquiry_details", { p_inquiry_id: id }).maybeSingle(),
    db.from("used_listing_messages").select("id,sender_id,body,created_at").eq("inquiry_id", id).order("created_at", { ascending: true }).limit(300),
  ]);
  const details = rawDetails as { listing_id: string; listing_title: string; listing_status: string; seller_id: string; seller_name: string | null; buyer_id: string; buyer_name: string | null } | null;
  if (!details) notFound();
  const mineIsSeller = details.seller_id === user.id;
  const currentUserName = mineIsSeller ? details.seller_name : details.buyer_name;
  const otherName = mineIsSeller ? details.buyer_name : details.seller_name;
  return <main dir="rtl" className="mx-auto max-w-3xl px-4 py-7 sm:px-6 lg:px-8">
    <Link href="/used-market/inquiries" className="inline-flex items-center gap-2 text-xs font-bold text-[var(--brand-orange)]"><ArrowRight size={16} />{t("usedMarket.inquiries")}</Link>
    <section className="mt-4 overflow-hidden rounded-3xl border border-[var(--line)] bg-white shadow-sm">
      <header className="border-b border-[var(--line)] p-4 sm:p-5">{details.listing_status === "published" ? <Link href={`/used-market/${details.listing_id}`} className="font-extrabold hover:text-[var(--brand-orange)]">{details.listing_title}</Link> : <p className="font-extrabold">{details.listing_title}</p>}<p className="mt-1 inline-flex items-center gap-1.5 text-xs text-[var(--muted)]"><ShieldCheck size={14} className="text-[#749a37]" />{t("usedMarket.secureConversation")}</p><p className="mt-2 text-xs text-[var(--muted)]">{currentUserName || t("usedMarket.sellerNameUnavailable")} · {otherName || t("usedMarket.sellerNameUnavailable")}</p></header>
      <div className="grid max-h-[60vh] min-h-64 content-start gap-3 overflow-y-auto bg-[var(--surface)] p-4" aria-live="polite">
        {error ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{t("errors.operationFailed")}</p> : (messages ?? []).map((message) => {
          const own = message.sender_id === user.id;
          return <article key={message.id} className={`max-w-[88%] rounded-2xl p-3 text-sm leading-6 shadow-sm ${own ? "mr-auto bg-[#f7941d] text-white" : "ml-auto bg-white"}`}><p className={`mb-1 text-[10px] font-extrabold ${own ? "text-white/75" : "text-[#749a37]"}`}>{own ? t("usedMarket.you") : otherName || t("usedMarket.sellerNameUnavailable")}</p><p className="whitespace-pre-wrap">{message.body}</p><time className={`mt-1 block text-[10px] ${own ? "text-white/70" : "text-[var(--muted)]"}`}>{new Date(message.created_at).toLocaleString("ar-EG")}</time></article>;
        })}
      </div>
      {details.listing_status === "sold" ? <p className="border-t border-[var(--line)] p-4 text-center text-sm text-[var(--muted)]">{t("usedMarket.soldNotice")}</p> : <MessageComposer inquiryId={id} />}
    </section>
  </main>;
}

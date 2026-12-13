import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { requireAdminPermission } from "@/lib/auth";
import { localized } from "@/lib/marketplace";
import { listingCategory, signUsedListingImages, type UsedListing } from "@/lib/used-market";
import { t } from "@/i18n";
import { createUsedMarketCategory, deleteModeratedUsedListing, moderateUsedListing, reviewUsedMarketReport, setUsedMarketDuration, updateUsedMarketCategory } from "@/app/used-market/actions";
import { WatermarkOverlay } from "@/components/media/watermark-overlay";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "إدارة سوق المستعمل", robots: { index: false, follow: false } };
const statuses = ["pending", "published", "rejected", "paused", "sold", "suspended", "expired"] as const;

export default async function AdminUsedMarketPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; owner?: string; category?: string; from?: string; to?: string; tab?: string; error?: string; saved?: string; updated?: string; deleted?: string }> }) {
  const { db } = await requireAdminPermission("used_listings.manage", "/admin/used-market");
  await db.rpc("expire_used_listings");
  const params = await searchParams;
  const tab = params.tab === "reports" || params.tab === "settings" ? params.tab : "listings";
  const status = statuses.includes(params.status as typeof statuses[number]) ? params.status! : "";
  const q = (params.q || "").trim().replace(/[%_,()[\].]/g, "").slice(0, 100);
  const owner = /^[0-9a-f-]{36}$/i.test(params.owner || "") ? params.owner! : "";
  const category = /^[0-9a-f-]{36}$/i.test(params.category || "") ? params.category! : "";
  const dateValue = (value?: string) => {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? "" : value;
  };
  const from = dateValue(params.from);
  const to = dateValue(params.to);
  let listingsQuery = db.from("used_listings").select("id,owner_id,category_id,title,description,price,contact_phone,condition,brand,model,location,contact_method,status,rejection_reason,featured,view_count,published_at,expires_at,created_at,updated_at,category:used_listing_categories(id,name,slug),images:used_listing_images(id,storage_path,is_primary,sort_order)").order("created_at", { ascending: false }).limit(100);
  if (status) listingsQuery = listingsQuery.eq("status", status);
  if (q) listingsQuery = listingsQuery.ilike("title", `%${q}%`);
  if (owner) listingsQuery = listingsQuery.eq("owner_id", owner);
  if (category) listingsQuery = listingsQuery.eq("category_id", category);
  if (from) listingsQuery = listingsQuery.gte("created_at", `${from}T00:00:00.000Z`);
  if (to) listingsQuery = listingsQuery.lte("created_at", `${to}T23:59:59.999Z`);
  const [{ data: listings, error: listingError }, { data: reports, error: reportError }, { data: categories }, { data: settings }] = await Promise.all([
    tab === "listings" ? listingsQuery : Promise.resolve({ data: [], error: null }),
    tab === "reports" ? db.from("used_listing_reports").select("id,listing_id,reporter_id,reason,details,status,created_at,listing:used_listings!inner(id,title,owner_id)").in("status", ["open", "reviewing"]).order("created_at", { ascending: false }).limit(100) : Promise.resolve({ data: [], error: null }),
    db.from("used_listing_categories").select("id,slug,name,is_active,sort_order").order("sort_order"),
    db.from("used_market_settings").select("listing_duration_days").eq("singleton", true).maybeSingle(),
  ]);
  const hydrated = await Promise.all((listings ?? []).map(async (listing) => {
    const [images, owner] = await Promise.all([
      signUsedListingImages(db, (listing.images ?? []) as UsedListing["images"]),
      db.rpc("get_used_listing_owner", { p_owner_id: listing.owner_id }).maybeSingle(),
    ]);
    return { ...listing, images, owner: owner.data as { full_name: string | null; email: string | null; phone: string | null } | null };
  }));

  return <section dir="rtl">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold text-[#749a37]">Matjark</p><h1 className="mt-1 text-2xl font-black">{t("usedMarket.adminTitle")}</h1><p className="mt-1 text-sm text-[var(--muted)]">{t("usedMarket.review")}</p></div></div>
    <nav className="mt-5 flex flex-wrap gap-2 border-b border-[var(--line)] pb-3"><Tab href="/admin/used-market" selected={tab === "listings"}>{t("usedMarket.review")}</Tab><Tab href="/admin/used-market?tab=reports" selected={tab === "reports"}>{t("usedMarket.reports")}{(reports ?? []).length ? ` (${reports!.length})` : ""}</Tab><Tab href="/admin/used-market?tab=settings" selected={tab === "settings"}>{t("usedMarket.categories")}</Tab></nav>
    {params.error || listingError || reportError ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm text-[#9a5811]">{t("errors.operationFailed")}</p> : null}
    {params.saved || params.updated || params.deleted ? <p role="status" className="mt-4 rounded-xl bg-[#f1f6e6] p-3 text-sm text-[#526d25]">{t("common.saved")}</p> : null}

    {tab === "settings" ? <div className="mt-5 grid gap-5">
      <form action={setUsedMarketDuration} className="rounded-2xl border border-[var(--line)] bg-white p-5"><h2 className="font-extrabold">{t("usedMarket.duration")}</h2><p className="mt-1 text-xs leading-5 text-[var(--muted)]">يبدأ احتساب المدة عند موافقة الإدارة على الإعلان.</p><div className="mt-3 flex flex-wrap items-center gap-3"><input name="listing_duration_days" type="number" min="7" max="180" defaultValue={settings?.listing_duration_days ?? 90} required className="min-h-11 w-32 rounded-xl border border-[var(--line)] px-3" /><button className="min-h-11 rounded-xl bg-[var(--brand-orange)] px-4 text-sm font-bold text-white">{t("usedMarket.saveSettings")}</button></div></form>
      <form action={createUsedMarketCategory} className="rounded-2xl border border-[var(--line)] bg-white p-5"><h2 className="font-extrabold">{t("usedMarket.categories")}</h2><div className="mt-3 flex gap-2"><input name="name" minLength={2} maxLength={80} required placeholder={t("usedMarket.category")} className="min-h-11 min-w-0 flex-1 rounded-xl border border-[var(--line)] px-3" /><button className="min-h-11 rounded-xl bg-[#282a2d] px-4 text-sm font-bold text-white">{t("common.add")}</button></div></form>
      <div className="grid gap-2">{(categories ?? []).map((category) => <div key={category.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-white p-4"><div><p className="font-bold">{localized(category.name)}</p><p className="mt-1 text-xs text-[var(--muted)]">{category.slug} · {category.is_active ? t("status.active") : t("status.inactive")}</p></div><form action={updateUsedMarketCategory}><input type="hidden" name="category_id" value={category.id} /><input type="hidden" name="is_active" value={String(!category.is_active)} /><button className="rounded-xl border border-[var(--line)] px-3 py-2 text-xs font-bold">{category.is_active ? "إيقاف التصنيف" : "تفعيل التصنيف"}</button></form></div>)}</div>
    </div> : null}

    {tab === "listings" ? <>
      <form action="/admin/used-market" method="get" className="mt-5 grid gap-2 rounded-2xl border border-[var(--line)] bg-white p-3 sm:grid-cols-2 lg:grid-cols-4"><input name="q" defaultValue={params.q} placeholder={t("usedMarket.searchPlaceholder")} className="min-h-11 rounded-xl border border-[var(--line)] px-3 text-sm" /><input name="owner" defaultValue={owner} placeholder={t("usedMarket.ownerId")} className="min-h-11 rounded-xl border border-[var(--line)] px-3 text-sm" /><select name="category" defaultValue={category} className="min-h-11 rounded-xl border border-[var(--line)] bg-white px-3 text-sm"><option value="">{t("usedMarket.allCategories")}</option>{(categories ?? []).map((item) => <option key={item.id} value={item.id}>{localized(item.name)}</option>)}</select><select name="status" defaultValue={status} className="min-h-11 rounded-xl border border-[var(--line)] bg-white px-3 text-sm"><option value="">{t("common.all")}</option>{statuses.map((value) => <option key={value} value={value}>{t(`usedMarket.status${value[0].toUpperCase()}${value.slice(1)}`)}</option>)}</select><input name="from" type="date" defaultValue={from} aria-label={t("usedMarket.dateFrom")} className="min-h-11 rounded-xl border border-[var(--line)] px-3 text-sm" /><input name="to" type="date" defaultValue={to} aria-label={t("usedMarket.dateTo")} className="min-h-11 rounded-xl border border-[var(--line)] px-3 text-sm" /><button className="min-h-11 rounded-xl bg-[#282a2d] px-4 text-sm font-bold text-white">{t("common.filter")}</button></form>
      {hydrated.length ? <div className="mt-4 grid gap-4">{hydrated.map((listing) => {
        const photo = listing.images?.find((image) => image.is_primary) ?? listing.images?.[0];
        return <article key={listing.id} className="grid gap-4 rounded-2xl border border-[var(--line)] bg-white p-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
          <div className="relative aspect-square overflow-hidden rounded-xl bg-[var(--surface)]">{photo?.signedUrl ? <><Image src={photo.signedUrl} alt={listing.title} fill unoptimized sizes="128px" className="object-cover" /><WatermarkOverlay seed={`used-${listing.id}-${photo.id ?? photo.storage_path}`} compact /></> : null}</div>
          <div className="min-w-0"><div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="font-extrabold">{listing.title}</h2><p className="mt-1 text-lg font-black text-[var(--brand-orange)]">{Number(listing.price).toLocaleString("ar-EG")} ج.م</p></div><span className="rounded-full bg-[var(--surface)] px-3 py-1 text-xs font-bold">{t(`usedMarket.status${listing.status[0].toUpperCase()}${listing.status.slice(1)}`)}</span></div>
            <p className="mt-2 line-clamp-2 text-sm leading-6 text-[var(--muted)]">{listing.description}</p><div className="mt-2 grid gap-1 text-xs text-[var(--muted)]"><span>{t("usedMarket.ownerId")}: {listing.owner_id}</span><span>{listing.owner?.full_name || "—"} · {listing.owner?.email || "—"} · {listing.contact_phone}</span><span>{localized(listingCategory(listing as UsedListing)?.name || null)} · {new Date(listing.created_at).toLocaleString("ar-EG")}</span></div>
            {listing.rejection_reason ? <p className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-800">{t("usedMarket.rejectionReason")}: {listing.rejection_reason}</p> : null}
            <form action={moderateUsedListing} className="mt-3 grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)_auto]">
              <input type="hidden" name="listing_id" value={listing.id} /><select name="review_action" defaultValue={listing.status === "pending" ? "published" : listing.status} className="min-h-10 rounded-lg border border-[var(--line)] bg-white px-2 text-xs"><option value="published">{t("usedMarket.approve")}</option><option value="rejected">{t("usedMarket.reject")}</option><option value="suspended">{t("usedMarket.suspend")}</option><option value="paused">{t("usedMarket.statusPaused")}</option><option value="sold">{t("usedMarket.statusSold")}</option></select><input name="reason" defaultValue={listing.rejection_reason || ""} maxLength={1000} placeholder={t("usedMarket.rejectionReason")} className="min-h-10 min-w-0 rounded-lg border border-[var(--line)] px-2 text-xs" /><button className="min-h-10 rounded-lg bg-[var(--brand-orange)] px-3 text-xs font-bold text-white">{t("common.save")}</button>
              <label className="flex items-center gap-2 text-xs sm:col-span-3"><input type="checkbox" name="featured" defaultChecked={listing.featured} />{t("usedMarket.feature")}</label>
            </form>
            <div className="mt-2 flex justify-between text-xs"><Link href={`/used-market/${listing.id}`} className="font-bold text-[var(--brand-orange)]">{t("usedMarket.details")}</Link><form action={deleteModeratedUsedListing}><input type="hidden" name="listing_id" value={listing.id} /><button className="font-bold text-red-700">{t("usedMarket.delete")}</button></form></div>
          </div>
        </article>;
      })}</div> : <p className="mt-5 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">{t("usedMarket.noListings")}</p>}
    </> : null}

    {tab === "reports" ? ((reports ?? []).length ? <div className="mt-5 grid gap-3">{reports!.map((report) => {
      const listing = Array.isArray(report.listing) ? report.listing[0] : report.listing;
      return <article key={report.id} className="rounded-2xl border border-[var(--line)] bg-white p-4"><div className="flex flex-wrap justify-between gap-2"><Link href={`/used-market/${report.listing_id}`} className="font-extrabold text-[var(--brand-orange)]">{listing?.title || t("usedMarket.title")}</Link><span className="text-xs text-[var(--muted)]">{new Date(report.created_at).toLocaleString("ar-EG")}</span></div><p className="mt-2 text-sm font-bold">{t(`usedMarket.${report.reason === "misleading" ? "reportMisleading" : report.reason === "prohibited" ? "reportProhibited" : report.reason === "scam" ? "reportScam" : report.reason === "duplicate" ? "reportDuplicate" : "reportOther"}`)}</p><p className="mt-1 text-xs leading-5 text-[var(--muted)]">{report.details || "—"}</p><p className="mt-2 text-[10px] text-[var(--muted)]">{report.reporter_id}</p><form action={reviewUsedMarketReport} className="mt-3 flex flex-wrap gap-2"><input type="hidden" name="report_id" value={report.id} /><button name="status" value="reviewing" className="min-h-9 rounded-lg border border-[var(--line)] px-3 text-xs">قيد المعالجة</button><button name="status" value="resolved" className="min-h-9 rounded-lg bg-[#edf5db] px-3 text-xs font-bold">تمت المعالجة</button><button name="status" value="dismissed" className="min-h-9 rounded-lg border border-[var(--line)] px-3 text-xs">إغلاق البلاغ</button></form></article>;
    })}</div> : <p className="mt-5 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">{t("usedMarket.noReports")}</p>) : null}
  </section>;
}

function Tab({ href, selected, children }: { href: string; selected: boolean; children: React.ReactNode }) {
  return <Link href={href} className={`rounded-xl px-3 py-2 text-xs font-bold ${selected ? "bg-[#282a2d] text-white" : "border border-[var(--line)] text-[var(--muted)]"}`}>{children}</Link>;
}

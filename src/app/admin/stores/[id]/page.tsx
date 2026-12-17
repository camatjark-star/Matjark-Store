import Link from "next/link";
import { notFound } from "next/navigation";
import Image from "next/image";
import { requireAdminPermission } from "@/lib/auth";
import { localized, safeRemoteImage, formatPrice } from "@/lib/marketplace";
import { StoreEditor } from "@/components/admin/store-editor";
import { StoreApprovalForm } from "@/components/admin/store-approval-form";
import { StoreOwnerLoginEmail } from "@/components/admin/store-owner-login-email";
import { ArchiveStoreButton } from "@/components/admin/archive-store-button";
import { DeleteAdminStoreButton } from "@/components/admin/delete-admin-store-button";
import type { StoreOwner } from "@/components/admin/store-owner-picker";
import { displayText, statusLabel, paymentMethodLabel } from "@/lib/localization";
import { StoreDetailTabs } from "@/components/admin/store-detail-tabs";
import { Store as StoreIcon } from "lucide-react";
import { saveAdminInventoryMode } from "@/app/actions";
import { INVENTORY_MODE_DESCRIPTIONS, INVENTORY_MODE_LABELS, INVENTORY_MODES, isMissingAuthorizedProductInventoryFunction, isMissingInventoryModeColumn, type ProductInventoryRow } from "@/lib/inventory";

export const dynamic = "force-dynamic";

type AdminStore = {
  id: string; owner_id: string; business_name: string; owner_name: string; slug: string;
  phone: string; email: string; commercial_register: string; tax_number: string;
  store_address: string; latitude: number | null; longitude: number | null;
  national_id_front_url: string; national_id_back_url: string; logo_url: string | null;
  banner_url: string | null; documents: unknown; description: unknown; additional_phones: string[];
  city: string | null; region: string | null; specialization: string | null;
  social_links: unknown; settings: unknown; is_open: boolean; status: string;
  rejection_reason: string | null; rating: number; approved_by: string | null; approved_at: string | null;
  created_at: string; updated_at: string;
  owner_account: StoreOwner | null;
};

export default async function AdminStoreDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ archived?: string; error?: string; media?: string; status?: string; inventory?: string; email_change?: string }> }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const { db, profile } = await requireAdminPermission("stores.manage");
  const [{ data: storeData }, { data: inventorySettings, error: inventorySettingsError }, { data: links }, { data: categories }, { data: productRows }, { data: orders }, { data: summaries, error: summaryError }, { data: activity }] = await Promise.all([
    db.rpc("get_admin_store_details", { p_vendor_id: id }),
    db.from("vendors").select("inventory_mode").eq("id", id).maybeSingle(),
    db.from("vendor_categories").select("category_id").eq("vendor_id", id),
    db.from("categories").select("id,name,slug,image_url,is_active").order("sort_order"),
    db.from("products").select("id,name,price,is_available").eq("vendor_id", id).order("created_at", { ascending: false }).limit(200),
    db.from("orders").select("id,order_number,status,total_amount,payment_method,payment_status,created_at").eq("vendor_id", id).order("created_at", { ascending: false }).limit(100),
    db.rpc("get_admin_vendor_summary"),
    db.from("audit_logs").select("id,action,metadata,created_at").eq("entity_type", "vendor").eq("entity_id", id).order("created_at", { ascending: false }).limit(50),
  ]);
  const store = storeData as AdminStore | null;
  if (!store) notFound();
  if (summaryError) throw summaryError;
  if (inventorySettingsError && !isMissingInventoryModeColumn(inventorySettingsError)) throw inventorySettingsError;
  const inventoryModeAvailable = !inventorySettingsError && Boolean(inventorySettings);
  const inventoryMode = inventorySettings?.inventory_mode ?? "tracked";
  const { data: inventoryRows, error: inventoryError } = inventoryModeAvailable && productRows?.length ? await db.rpc("get_authorized_product_inventory", {
    p_vendor_id: id,
    p_product_ids: productRows.map((product) => product.id),
    p_stock_filter: null,
  }) : { data: [], error: null };
  const inventoryFunctionUnavailable = isMissingAuthorizedProductInventoryFunction(inventoryError);
  if (inventoryError && !inventoryFunctionUnavailable) throw inventoryError;
  const inventoryDataAvailable = inventoryModeAvailable && !inventoryFunctionUnavailable;
  const inventoryById = new Map<string, number>(((inventoryRows ?? []) as ProductInventoryRow[]).map((row) => [row.product_id, row.stock_quantity]));
  const products = (productRows ?? []).map((product) => ({ ...product, stock_quantity: inventoryDataAvailable ? inventoryById.get(product.id) ?? 0 : null }));
  const owner = store.owner_account;
  const selected = (links ?? []).map((link) => link.category_id);
  const summary = (summaries ?? []).find((item: { vendor_id: string }) => item.vendor_id === id) as { product_count: number; order_count: number; delivered_order_count: number; delivered_sales: number } | undefined;
  const deliveredCount = Number(summary?.delivered_order_count ?? 0);
  const inventoryUnits = inventoryDataAvailable ? products.reduce((sum, product) => sum + Number(product.stock_quantity), 0) : "غير متاح";
  const orderIds = (orders ?? []).map((order) => order.id);
  const { data: payments } = orderIds.length ? await db.from("payments").select("order_id,status,amount,method").in("order_id", orderIds) : { data: [] };
  const paymentByOrder = new Map((payments ?? []).map((payment) => [payment.order_id, payment]));
  const logo = safeRemoteImage(store.logo_url);
  const metrics = [["المنتجات", Number(summary?.product_count ?? 0)], ["الطلبات", Number(summary?.order_count ?? 0)], ["الطلبات المسلّمة", deliveredCount], ["قيمة الطلبات المسلّمة", formatPrice(Number(summary?.delivered_sales ?? 0))], ["الكميات الداخلية", inventoryUnits]];
  return <>
    <div className="overflow-hidden rounded-3xl border border-[var(--line)] bg-gradient-to-l from-[#fff3e4] via-white to-[#eef5df] p-5">
      <div className="flex flex-wrap items-center gap-3">
        {logo ? <Image src={logo} alt="" width={64} height={64} className="h-16 w-16 rounded-2xl object-cover"/> : <span className="grid h-16 w-16 place-items-center rounded-2xl bg-white text-[var(--brand-orange)]"><StoreIcon /></span>}
        <div><p className="text-xs font-bold text-[var(--brand-orange)]">ملف المتجر</p><h1 className="mt-1 text-2xl font-black">{displayText(store.business_name)}</h1><p className="mt-1 text-sm text-[var(--muted)]">{displayText(store.owner_name)} · {statusLabel(store.status)} · {store.is_open ? "مفتوح" : "مغلق"}</p></div>
        <Link href="/admin/stores" className="mr-auto rounded-xl border border-[var(--line)] bg-white px-4 py-2.5 text-sm font-bold text-[var(--brand-orange)]">كل المتاجر</Link>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-5">{metrics.map(([title, value]) => <div key={String(title)} className="rounded-xl bg-white/90 p-3 ring-1 ring-[var(--line)]"><p className="text-[10px] font-bold text-[var(--muted)]">{title}</p><b className="mt-1 block truncate text-lg">{value}</b></div>)}</div>
    </div>
    {query.archived ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">أُرشف المتجر مع الاحتفاظ بسجلاته التاريخية.</p> : null}
    {query.inventory === "updated" ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم تحديث طريقة إدارة المخزون.</p> : null}
    {query.status === "saved" ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم تحديث حالة المتجر.</p> : null}
    {query.email_change === "requested" ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">سُجّل طلب تغيير بريد الدخول وأُرسل إشعار للمالك. لن يتغير البريد حتى يطلب رسالة التأكيد ويؤكد العنوان الجديد.</p> : null}
    {query.error === "email_invalid" ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">أدخل بريداً إلكترونياً صالحاً.</p> : null}
    {query.error === "email_duplicate" ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">البريد مستخدم بالفعل في حساب آخر.</p> : null}
    {query.error === "email_request" ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر إنشاء طلب تغيير البريد. لم يُعدّل بريد الدخول.</p> : null}
    {query.error && !["email_invalid", "email_duplicate", "email_request"].includes(query.error) ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر إكمال العملية. لم يتم تأكيد نجاحها؛ تحقق من البيانات والصلاحيات ثم أعد المحاولة.</p> : null}
    {query.media ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تم حفظ المتجر لكن لم يكتمل رفع إحدى الصور. استخدم قسم الصور لإعادة المحاولة.</p> : null}
    {inventoryFunctionUnavailable ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر تحميل كميات المخزون؛ يلزم تطبيق ترحيل المخزون أو تحديث مخطط قاعدة البيانات. بقية تفاصيل المتجر متاحة.</p> : null}
    <p className="mt-2 text-xs text-[var(--muted)]">أُنشئ: {new Date(store.created_at).toLocaleString("ar-EG")} · آخر تعديل: {new Date(store.updated_at).toLocaleString("ar-EG")}</p>
    <p className="mt-3 text-xs text-[var(--muted)]">التقييم: {Number(store.rating).toFixed(2)} · تاريخ الاعتماد: {store.approved_at ? new Date(store.approved_at).toLocaleString("ar-EG") : "غير معتمد"}{store.approved_by ? ` · حساب الاعتماد: ${store.approved_by}` : ""}</p>
    <StoreDetailTabs
      overview={<div className="grid gap-3"><div className="rounded-2xl border border-[var(--line)] bg-white p-5"><h2 className="text-lg font-black">ملخص التشغيل</h2><div className="mt-4 grid gap-2 sm:grid-cols-2">{metrics.map(([title,value])=><div key={String(title)} className="rounded-xl bg-[var(--surface)] p-4"><p className="text-xs text-[var(--muted)]">{title}</p><b className="mt-1 block text-xl">{value}</b></div>)}</div></div>{profile.role==="super_admin"?<div className="flex flex-wrap gap-3">{store.status!=="archived"?<><StoreApprovalForm storeId={store.id} status={store.status} rejectionReason={store.rejection_reason}/><ArchiveStoreButton storeId={store.id}/></>:null}<DeleteAdminStoreButton storeId={store.id} storeName={displayText(store.business_name)}/></div>:null}</div>}
      data={<StoreEditor store={store} categories={categories ?? []} selected={selected} owner={owner} canTransfer={profile.role==="super_admin"} canViewPrivateFields={profile.role==="super_admin"||!profile.staff_permissions_enforced}/>}
      owner={<div className="grid gap-3">{owner?<div className="rounded-2xl border border-[var(--line)] bg-white p-5"><h2 className="text-lg font-black">المالك الحالي</h2><p className="mt-3 text-sm font-bold">{owner.full_name||owner.email}</p><p className="mt-1 text-xs text-[var(--muted)]">{owner.email} · {owner.phone||"لا يوجد هاتف"}</p></div>:null}{profile.role==="super_admin"&&owner?<StoreOwnerLoginEmail storeId={store.id} currentEmail={owner.email}/>:null}</div>}
      products={<section className="rounded-2xl border border-[var(--line)] bg-white p-5"><div className="flex items-center justify-between gap-3"><h2 className="text-lg font-black">منتجات المتجر</h2><Link href="/admin/products" className="text-xs font-bold text-[var(--brand-orange)]">إدارة المنتجات</Link></div>{products.length?<div className="mt-3 grid gap-2">{products.map((product)=><Link key={product.id} href={`/admin/products/${product.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] p-3"><span className="truncate text-sm font-bold">{localized(product.name)}</span><span className="shrink-0 text-xs text-[var(--muted)]">{formatPrice(Number(product.price))}{inventoryDataAvailable ? ` · كمية داخلية ${product.stock_quantity}` : ""} · {product.is_available?"منشور":"مخفي"}</span></Link>)}</div>:<p className="mt-3 text-sm text-[var(--muted)]">لا توجد منتجات مرتبطة بهذا المتجر.</p>}</section>}
      orders={<section className="rounded-2xl border border-[var(--line)] bg-white p-5"><h2 className="text-lg font-black">الطلبات والمدفوعات</h2>{orders?.length?<div className="mt-3 grid gap-2">{orders.map((order)=>{const payment=paymentByOrder.get(order.id);return <article key={order.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] p-3"><div><p className="font-bold">{order.order_number} · {statusLabel(order.status)}</p><p className="mt-1 text-xs text-[var(--muted)]">{new Date(order.created_at).toLocaleString("ar-EG")} · {paymentMethodLabel(order.payment_method)} · الدفع: {statusLabel(payment?.status??order.payment_status)}</p></div><strong>{formatPrice(Number(order.total_amount))}</strong></article>})}</div>:<p className="mt-3 text-sm text-[var(--muted)]">لا توجد طلبات.</p>}</section>}
      finance={<div className="rounded-2xl border border-[var(--line)] bg-white p-5"><h2 className="text-lg font-black">الحسابات والعمليات المالية</h2><div className="mt-4 grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-[var(--surface)] p-4"><p className="text-xs text-[var(--muted)]">المبيعات المسلّمة</p><b className="mt-1 block">{formatPrice(Number(summary?.delivered_sales??0))}</b></div><div className="rounded-xl bg-[var(--surface)] p-4"><p className="text-xs text-[var(--muted)]">عدد الطلبات</p><b className="mt-1 block">{summary?.order_count??orders?.length??0}</b></div><div className="rounded-xl bg-[var(--surface)] p-4"><p className="text-xs text-[var(--muted)]">المدفوعات المعروضة</p><b className="mt-1 block">{payments?.length??0}</b></div></div></div>}
      employees={<div className="rounded-2xl border border-[var(--line)] bg-white p-5"><h2 className="text-lg font-black">الموظفون والصلاحيات</h2><p className="mt-3 text-sm text-[var(--muted)]">إدارة موظفي المتجر متاحة وفق صلاحيات الحساب. لا توجد حالياً علاقة موظف-متجر منفصلة في نموذج المتجر الحالي.</p></div>}
      settings={<div className="grid gap-4 rounded-2xl border border-[var(--line)] bg-white p-5"><div><h2 className="text-lg font-black">طريقة إدارة مخزون المتجر</h2><p className="mt-2 text-sm text-[var(--muted)]">تغيير النمط لا يحذف الكميات الحالية أو معلومات الطلبات السابقة.</p></div>{inventoryModeAvailable ? <form action={saveAdminInventoryMode} className="grid gap-3"><input type="hidden" name="vendor_id" value={store.id}/><label className="grid gap-2 text-sm font-bold">طريقة إدارة المخزون<select name="inventory_mode" defaultValue={inventoryMode} className="rounded-xl border border-[var(--line)] px-3 py-3">{INVENTORY_MODES.map((mode)=><option key={mode} value={mode}>{INVENTORY_MODE_LABELS[mode]}</option>)}</select></label>{INVENTORY_MODES.map((mode)=><p key={mode} className="text-xs text-[var(--muted)]"><b>{INVENTORY_MODE_LABELS[mode]}:</b> {INVENTORY_MODE_DESCRIPTIONS[mode]}</p>)}<button className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 text-sm font-bold text-white">حفظ طريقة إدارة المخزون</button></form> : <p role="alert" className="rounded-xl bg-orange-50 p-3 text-sm text-orange-900">إعدادات نمط المخزون غير متاحة حالياً؛ يلزم تحديث قاعدة البيانات أولاً. بقية تفاصيل المتجر متاحة.</p>}</div>}
      activity={<section className="rounded-2xl border border-[var(--line)] bg-white p-5"><h2 className="text-lg font-black">سجل المتجر</h2>{activity?.length?<div className="mt-3 grid gap-2">{activity.map((event)=>{const metadata=event.metadata&&typeof event.metadata==="object"?event.metadata as Record<string,unknown>:{};return <article key={event.id} className="rounded-xl border border-[var(--line)] p-3"><b>{event.action}</b><p className="mt-1 text-xs text-[var(--muted)]">{new Date(event.created_at).toLocaleString("ar-EG")}</p>{metadata.status?<p className="mt-2 text-sm">الحالة: {statusLabel(String(metadata.status))}</p>:null}</article>})}</div>:<p className="mt-3 text-sm text-[var(--muted)]">لا يوجد سجل نشاط مسجل لهذا المتجر بعد.</p>}</section>}
    />
  </>;
}

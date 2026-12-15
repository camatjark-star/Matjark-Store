import Link from "next/link";
import { notFound } from "next/navigation";
import Image from "next/image";
import { requireAdminPermission } from "@/lib/auth";
import { localized, safeRemoteImage, formatPrice } from "@/lib/marketplace";
import { StoreEditor } from "@/components/admin/store-editor";
import { StoreApprovalForm } from "@/components/admin/store-approval-form";
import { StoreOwnerLoginEmail } from "@/components/admin/store-owner-login-email";
import { ArchiveStoreButton } from "@/components/admin/archive-store-button";
import type { StoreOwner } from "@/components/admin/store-owner-picker";
import { displayText, statusLabel, paymentMethodLabel } from "@/lib/localization";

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

export default async function AdminStoreDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ archived?: string; error?: string; media?: string; status?: string; email_change?: string }> }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const { db, profile } = await requireAdminPermission("stores.manage");
  const [{ data: storeData }, { data: links }, { data: categories }, { data: products }, { data: orders }, { data: summaries }, { data: activity }] = await Promise.all([
    db.rpc("get_admin_store_details", { p_vendor_id: id }),
    db.from("vendor_categories").select("category_id").eq("vendor_id", id),
    db.from("categories").select("id,name,slug,image_url,is_active").order("sort_order"),
    db.from("products").select("id,name,price,stock_quantity,is_available").eq("vendor_id", id).order("created_at", { ascending: false }).limit(200),
    db.from("orders").select("id,order_number,status,total_amount,payment_method,payment_status,created_at").eq("vendor_id", id).order("created_at", { ascending: false }).limit(100),
    db.rpc("get_admin_vendor_summary"),
    db.from("audit_logs").select("id,action,metadata,created_at").eq("entity_type", "vendor").eq("entity_id", id).order("created_at", { ascending: false }).limit(50),
  ]);
  const store = storeData as AdminStore | null;
  if (!store) notFound();
  const owner = store.owner_account;
  const selected = (links ?? []).map((link) => link.category_id);
  const summary = (summaries ?? []).find((item: { vendor_id: string }) => item.vendor_id === id) as { product_count: number; order_count: number; delivered_sales: number } | undefined;
  const deliveredCount = (orders ?? []).filter((order) => order.status === "delivered").length;
  const inventoryUnits = (products ?? []).reduce((sum, product) => sum + Number(product.stock_quantity), 0);
  const orderIds = (orders ?? []).map((order) => order.id);
  const { data: payments } = orderIds.length ? await db.from("payments").select("order_id,status,amount,method").in("order_id", orderIds) : { data: [] };
  const paymentByOrder = new Map((payments ?? []).map((payment) => [payment.order_id, payment]));
  const logo = safeRemoteImage(store.logo_url);
  return <>
    <div className="flex flex-wrap items-center gap-3">{logo ? <Image src={logo} alt="" width={64} height={64} className="h-16 w-16 rounded-xl object-cover"/> : null}<div><h1 className="text-2xl font-black">{displayText(store.business_name)}</h1><p className="mt-1 text-sm text-[var(--muted)]">{displayText(store.owner_name)} · {statusLabel(store.status)} · {store.is_open ? "مفتوح" : "مغلق"}</p></div><Link href="/admin/stores" className="mr-auto text-sm font-bold text-[var(--brand-orange)]">كل المتاجر</Link></div>
    {query.archived ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">أُرشف المتجر مع الاحتفاظ بسجلاته التاريخية.</p> : null}
    {query.status === "saved" ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم تحديث حالة المتجر.</p> : null}
    {query.email_change === "requested" ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">سُجّل طلب تغيير بريد الدخول وأُرسل إشعار للمالك. لن يتغير البريد حتى يطلب رسالة التأكيد ويؤكد العنوان الجديد.</p> : null}
    {query.error === "email_invalid" ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">أدخل بريداً إلكترونياً صالحاً.</p> : null}
    {query.error === "email_duplicate" ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">البريد مستخدم بالفعل في حساب آخر.</p> : null}
    {query.error === "email_request" ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر إنشاء طلب تغيير البريد. لم يُعدّل بريد الدخول.</p> : null}
    {query.error && !["email_invalid", "email_duplicate", "email_request"].includes(query.error) ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر إكمال العملية. لم يتم تأكيد نجاحها؛ تحقق من البيانات والصلاحيات ثم أعد المحاولة.</p> : null}
    {query.media ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تم حفظ المتجر لكن لم يكتمل رفع إحدى الصور. استخدم قسم الصور لإعادة المحاولة.</p> : null}
    <p className="mt-2 text-xs text-[var(--muted)]">أُنشئ: {new Date(store.created_at).toLocaleString("ar-EG")} · آخر تعديل: {new Date(store.updated_at).toLocaleString("ar-EG")}</p>
    <p className="mt-1 text-xs text-[var(--muted)]">التقييم: {Number(store.rating).toFixed(2)} · تاريخ الاعتماد: {store.approved_at ? new Date(store.approved_at).toLocaleString("ar-EG") : "غير معتمد"}{store.approved_by ? ` · حساب الاعتماد: ${store.approved_by}` : ""}</p>
    <div className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">{[["المنتجات", summary?.product_count ?? products?.length ?? 0], ["الطلبات", summary?.order_count ?? orders?.length ?? 0], ["الطلبات المسلّمة المعروضة", deliveredCount], ["المبيعات المسلّمة", formatPrice(Number(summary?.delivered_sales ?? 0))], ["وحدات المخزون المعروضة", inventoryUnits]].map(([title, value]) => <div key={String(title)} className="rounded-xl border border-[var(--line)] p-4"><p className="text-xs text-[var(--muted)]">{title}</p><b className="mt-2 block text-xl">{value}</b></div>)}</div>
    {profile.role === "super_admin" && store.status !== "archived" ? <StoreApprovalForm storeId={store.id} status={store.status} rejectionReason={store.rejection_reason}/> : null}
    {profile.role === "super_admin" && store.status !== "archived" ? <div className="mt-3"><ArchiveStoreButton storeId={store.id}/></div> : null}
    {profile.role === "super_admin" && owner ? <StoreOwnerLoginEmail storeId={store.id} currentEmail={owner.email}/> : null}
    <StoreEditor store={store} categories={categories ?? []} selected={selected} owner={owner}
      canTransfer={profile.role === "super_admin"}
      canEditPrivateFields={profile.role === "super_admin" || !profile.staff_permissions_enforced}/>
    <section className="mt-8"><h2 className="text-xl font-black">منتجات المتجر</h2>{products?.length ? <div className="mt-3 grid gap-2">{products.map((product) => <Link key={product.id} href={`/admin/products/${product.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] p-3"><span className="truncate text-sm font-bold">{localized(product.name)}</span><span className="shrink-0 text-xs text-[var(--muted)]">{formatPrice(Number(product.price))} · مخزون {product.stock_quantity} · {product.is_available ? "منشور" : "مخفي"}</span></Link>)}</div> : <p className="mt-3 text-sm text-[var(--muted)]">لا توجد منتجات مرتبطة بهذا المتجر.</p>}</section>
    <section className="mt-8"><h2 className="text-xl font-black">الطلبات والمدفوعات</h2>{orders?.length ? <div className="mt-3 grid gap-2">{orders.map((order) => { const payment = paymentByOrder.get(order.id); return <article key={order.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] p-3"><div><p className="font-bold">{order.order_number} · {statusLabel(order.status)}</p><p className="mt-1 text-xs text-[var(--muted)]">{new Date(order.created_at).toLocaleString("ar-EG")} · {paymentMethodLabel(order.payment_method)} · الدفع: {statusLabel(payment?.status ?? order.payment_status)}</p></div><strong>{formatPrice(Number(order.total_amount))}</strong></article>; })}</div> : <p className="mt-3 text-sm text-[var(--muted)]">لا توجد طلبات.</p>}</section>
    <section className="mt-8"><h2 className="text-xl font-black">سجل المتجر</h2>{activity?.length ? <div className="mt-3 grid gap-2">{activity.map((event) => { const metadata = event.metadata && typeof event.metadata === "object" ? event.metadata as Record<string, unknown> : {}; const changed = Array.isArray(metadata.changed_fields) ? metadata.changed_fields.map(String) : []; const fieldNames: Record<string, string> = { business_name: "اسم المتجر", owner_name: "المسؤول", phone: "الهاتف", email: "البريد التجاري", additional_phones: "الهواتف الإضافية", owner_id: "المالك", slug: "الرابط", description: "الوصف", category_id: "التصنيف", store_address: "العنوان", latitude: "خط العرض", longitude: "خط الطول", logo_url: "الشعار", banner_url: "الغلاف", is_open: "حالة الفتح", status: "الحالة" }; return <article key={event.id} className="rounded-xl border border-[var(--line)] p-3"><b>{event.action}</b><p className="mt-1 text-xs text-[var(--muted)]">{new Date(event.created_at).toLocaleString("ar-EG")}</p>{changed.length ? <p className="mt-2 text-sm">الحقول المعدلة: {changed.map((name) => fieldNames[name] || name).join("، ")}</p> : null}{metadata.status ? <p className="mt-2 text-sm">الحالة: {statusLabel(String(metadata.status))}</p> : null}{metadata.previous_owner_id ? <p className="mt-2 break-all text-xs">المالك السابق: {String(metadata.previous_owner_id)} · المالك الجديد: {String(metadata.owner_id)}</p> : null}</article>; })}</div> : <p className="mt-3 text-sm text-[var(--muted)]">لا يوجد سجل نشاط مسجل لهذا المتجر بعد.</p>}</section>
  </>;
}

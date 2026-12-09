import Link from "next/link";
import { notFound } from "next/navigation";
import Image from "next/image";
import { requireAdminPermission } from "@/lib/auth";
import { localized, safeRemoteImage, formatPrice } from "@/lib/marketplace";
import { StoreEditor } from "@/components/admin/store-editor";
import { setAdminStoreApproval } from "@/app/actions";
import { ArchiveStoreButton } from "@/components/admin/archive-store-button";
import { displayText, statusLabel, paymentMethodLabel } from "@/lib/localization";

export const dynamic = "force-dynamic";

export default async function AdminStoreDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ archived?: string; error?: string }> }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const { db, profile } = await requireAdminPermission("stores.manage");
  const [{ data: store }, { data: links }, { data: categories }, { data: products }, { data: orders }, { data: owners }, { data: summaries }, { data: activity }] = await Promise.all([
    db.from("vendors").select("id,owner_id,business_name,owner_name,slug,phone,email,store_address,logo_url,banner_url,description,is_open,status").eq("id", id).maybeSingle(),
    db.from("vendor_categories").select("category_id").eq("vendor_id", id),
    db.from("categories").select("id,name,slug,image_url").eq("is_active", true).order("sort_order"),
    db.from("products").select("id,name,price,stock_quantity,is_available").eq("vendor_id", id).order("created_at", { ascending: false }).limit(200),
    db.from("orders").select("id,order_number,status,total_amount,payment_method,payment_status,created_at").eq("vendor_id", id).order("created_at", { ascending: false }).limit(100),
    db.from("profiles").select("id,full_name,email").eq("role", "vendor").eq("is_active", true).order("full_name").limit(500),
    db.rpc("get_admin_vendor_summary"),
    db.from("audit_logs").select("id,action,metadata,created_at").eq("entity_type", "vendor").eq("entity_id", id).order("created_at", { ascending: false }).limit(50),
  ]);
  if (!store) notFound();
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
    {query.archived ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">أُرشف المتجر مع الاحتفاظ بسجلاته التاريخية.</p> : null}{query.error ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر أرشفة المتجر.</p> : null}
    <div className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">{[["المنتجات", summary?.product_count ?? products?.length ?? 0], ["الطلبات", summary?.order_count ?? orders?.length ?? 0], ["الطلبات المسلّمة المعروضة", deliveredCount], ["المبيعات المسلّمة", formatPrice(Number(summary?.delivered_sales ?? 0))], ["وحدات المخزون المعروضة", inventoryUnits]].map(([title, value]) => <div key={String(title)} className="rounded-xl border border-[var(--line)] p-4"><p className="text-xs text-[var(--muted)]">{title}</p><b className="mt-2 block text-xl">{value}</b></div>)}</div>
    {profile.role === "super_admin" ? <form action={setAdminStoreApproval} className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-[var(--surface)] p-3"><input type="hidden" name="vendor_id" value={store.id}/><label className="text-sm font-bold">حالة الاعتماد<select name="status" defaultValue={store.status} className="mr-2 rounded-lg border px-3 py-2 text-sm">{["pending", "approved", "rejected"].map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}</select></label><button className="rounded-lg bg-[var(--brand-orange)] px-3 py-2 text-sm font-bold text-white">حفظ الحالة</button></form> : null}
    {profile.role === "super_admin" && store.status !== "archived" ? <div className="mt-3"><ArchiveStoreButton storeId={store.id}/></div> : null}
    <StoreEditor store={store} categories={categories ?? []} selected={selected} owners={owners ?? []} canTransfer={profile.role === "super_admin"}/>
    <section className="mt-8"><h2 className="text-xl font-black">منتجات المتجر</h2>{products?.length ? <div className="mt-3 grid gap-2">{products.map((product) => <Link key={product.id} href={`/admin/products/${product.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] p-3"><span className="truncate text-sm font-bold">{localized(product.name)}</span><span className="shrink-0 text-xs text-[var(--muted)]">{formatPrice(Number(product.price))} · مخزون {product.stock_quantity} · {product.is_available ? "منشور" : "مخفي"}</span></Link>)}</div> : <p className="mt-3 text-sm text-[var(--muted)]">لا توجد منتجات مرتبطة بهذا المتجر.</p>}</section>
    <section className="mt-8"><h2 className="text-xl font-black">الطلبات والمدفوعات</h2>{orders?.length ? <div className="mt-3 grid gap-2">{orders.map((order) => { const payment = paymentByOrder.get(order.id); return <article key={order.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] p-3"><div><p className="font-bold">{order.order_number} · {statusLabel(order.status)}</p><p className="mt-1 text-xs text-[var(--muted)]">{new Date(order.created_at).toLocaleString("ar-EG")} · {paymentMethodLabel(order.payment_method)} · الدفع: {statusLabel(payment?.status ?? order.payment_status)}</p></div><strong>{formatPrice(Number(order.total_amount))}</strong></article>; })}</div> : <p className="mt-3 text-sm text-[var(--muted)]">لا توجد طلبات.</p>}</section>
    <section className="mt-8"><h2 className="text-xl font-black">سجل المتجر</h2>{activity?.length ? <div className="mt-3 grid gap-2">{activity.map((event) => <article key={event.id} className="rounded-xl border border-[var(--line)] p-3"><b>{event.action}</b><p className="mt-1 text-xs text-[var(--muted)]">{new Date(event.created_at).toLocaleString("ar-EG")}</p></article>)}</div> : <p className="mt-3 text-sm text-[var(--muted)]">لا يوجد سجل نشاط مسجل لهذا المتجر بعد.</p>}</section>
  </>;
}

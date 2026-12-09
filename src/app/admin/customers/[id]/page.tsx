import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { formatPrice } from "@/lib/marketplace";
import { statusLabel } from "@/lib/localization";
import { updateCustomerAdminProfile } from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function AdminCustomerDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; error?: string }> }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const { db } = await requireAdminPermission("customers.manage");
  const [{ data: customer }, { data: addresses, error: addressError }, { data: orders, error: orderError }, { data: activity }] = await Promise.all([
    db.from("profiles").select("id,full_name,email,phone,is_active,created_at").eq("id", id).eq("role", "customer").maybeSingle(),
    db.from("addresses").select("id,label,line1,line2,city,country,is_default,created_at").eq("user_id", id).order("is_default", { ascending: false }).limit(100),
    db.from("parent_orders").select("id,order_number,total_amount,created_at,child_orders:orders(id,status,total_amount,vendor:vendors(business_name))").eq("customer_id", id).order("created_at", { ascending: false }).limit(100),
    db.from("audit_logs").select("id,action,entity_type,metadata,created_at").eq("entity_id", id).order("created_at", { ascending: false }).limit(50),
  ]);
  if (!customer) notFound();
  const orderRows = (orders ?? []) as unknown as { id: string; order_number: string; total_amount: number; created_at: string; child_orders: { id: string; status: string; total_amount: number; vendor: { business_name: string } | { business_name: string }[] | null }[] }[];
  const totalSpent = orderRows.reduce((sum, order) => sum + (order.child_orders ?? []).filter((child) => child.status === "delivered").reduce((childSum, child) => childSum + Number(child.total_amount), 0), 0);
  return <>
    <Link href="/admin/customers" className="text-sm font-bold text-[var(--brand-orange)]">← قائمة العملاء</Link>
    <h1 className="mt-3 text-2xl font-black">{customer.full_name || "عميل"}</h1>
    <p className="mt-1 text-sm text-[var(--muted)]">{customer.email} · {customer.is_active ? "حساب نشط" : "حساب موقوف"}</p>
    {query.saved ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم حفظ بيانات العميل.</p> : null}
    {query.error ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر حفظ بيانات العميل.</p> : null}
    <div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-xl border border-[var(--line)] p-4"><p className="text-xs text-[var(--muted)]">عدد الطلبات</p><b className="mt-2 block text-xl">{orderRows.length}</b></div><div className="rounded-xl border border-[var(--line)] p-4"><p className="text-xs text-[var(--muted)]">إجمالي المشتريات المسلّمة</p><b className="mt-2 block text-xl">{formatPrice(totalSpent)}</b></div></div>
    <form action={updateCustomerAdminProfile} className="mt-5 grid gap-3 rounded-2xl border border-[var(--line)] p-4 sm:grid-cols-2"><input type="hidden" name="customer_id" value={customer.id}/><h2 className="font-extrabold sm:col-span-2">بيانات التواصل</h2><label className="grid gap-1 text-sm font-bold">الاسم<input name="full_name" required maxLength={100} defaultValue={customer.full_name ?? ""} className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"/></label><label className="grid gap-1 text-sm font-bold">رقم الهاتف<input name="phone" maxLength={30} defaultValue={customer.phone ?? ""} className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"/></label><p className="text-xs text-[var(--muted)] sm:col-span-2">البريد الإلكتروني مرتبط بحساب المصادقة ولا يمكن تغييره من هذه الصفحة.</p><button className="rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 font-bold text-white sm:col-span-2">حفظ البيانات</button></form>
    <section className="mt-7"><h2 className="text-lg font-black">العناوين</h2>{addressError ? <p className="mt-3 text-sm">تعذر تحميل العناوين.</p> : addresses?.length ? <div className="mt-3 grid gap-2">{addresses.map((address) => <article key={address.id} className="rounded-xl border border-[var(--line)] p-3"><p className="font-bold">{address.label}{address.is_default ? " · افتراضي" : ""}</p><p className="mt-1 text-sm text-[var(--muted)]">{address.line1}{address.line2 ? `، ${address.line2}` : ""} · {address.city} · {address.country}</p></article>)}</div> : <p className="mt-3 text-sm text-[var(--muted)]">لا توجد عناوين محفوظة.</p>}</section>
    <section className="mt-7"><h2 className="text-lg font-black">الطلبات</h2>{orderError ? <p className="mt-3 text-sm">تعذر تحميل الطلبات.</p> : orderRows.length ? <div className="mt-3 grid gap-2">{orderRows.map((order) => <article key={order.id} className="flex flex-wrap justify-between gap-3 rounded-xl border border-[var(--line)] p-3"><div><b>{order.order_number}</b><p className="mt-1 text-xs text-[var(--muted)]">{new Date(order.created_at).toLocaleString("ar-EG")}</p><ul className="mt-2 grid gap-1 text-xs text-[var(--muted)]">{(order.child_orders ?? []).map((child) => { const vendor = Array.isArray(child.vendor) ? child.vendor[0]?.business_name : child.vendor?.business_name; return <li key={child.id}>{vendor || "متجر"} · {statusLabel(child.status)}</li>; })}</ul></div><strong>{formatPrice(Number(order.total_amount))}</strong></article>)}</div> : <p className="mt-3 text-sm text-[var(--muted)]">لا توجد طلبات.</p>}</section>
    <section className="mt-7"><h2 className="text-lg font-black">سجل النشاط</h2>{activity?.length ? <div className="mt-3 grid gap-2">{activity.map((item) => <article key={item.id} className="rounded-xl border border-[var(--line)] p-3"><p className="font-bold">{item.action} · {item.entity_type}</p><p className="mt-1 text-xs text-[var(--muted)]">{new Date(item.created_at).toLocaleString("ar-EG")}</p></article>)}</div> : <p className="mt-3 text-sm text-[var(--muted)]">لا يوجد سجل نشاط مرتبط.</p>}</section>
  </>;
}

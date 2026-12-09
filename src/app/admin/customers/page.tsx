import Link from "next/link";
import { requireAdminPermission } from "@/lib/auth";
import { displayText } from "@/lib/localization";
import { inviteCustomerAccount, setCustomerActive } from "@/app/actions";

export const dynamic = "force-dynamic";
const pageSize = 30;

export default async function AdminCustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; state?: string; invited?: string; error?: string }> }) {
  const { db, profile } = await requireAdminPermission("customers.manage");
  const params = await searchParams;
  const q = (params.q || "").trim().replace(/[%,()*.:'"\\]/g, " ").slice(0, 80);
  const state = ["active", "inactive"].includes(params.state || "") ? params.state : "all";
  const page = Math.max(1, Math.min(5000, Math.trunc(Number(params.page) || 1)));
  let query = db.from("profiles").select("id,full_name,email,phone,is_active,created_at", { count: "exact" }).eq("role", "customer").order("created_at", { ascending: false });
  if (q) query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%`);
  if (state === "active") query = query.eq("is_active", true);
  if (state === "inactive") query = query.eq("is_active", false);
  const { data, error, count } = await query.range((page - 1) * pageSize, page * pageSize - 1);
  const pages = Math.max(1, Math.ceil((count ?? 0) / pageSize));
  const href = (target: number) => `/admin/customers?${new URLSearchParams({ ...(q ? { q } : {}), ...(state !== "all" ? { state } : {}), page: String(target) })}`;
  const errors: Record<string, string> = { setup: "إعداد دعوات Supabase غير مكتمل على الخادم.", invalid: "راجع الاسم والبريد الإلكتروني.", exists: "يوجد حساب بهذا البريد الإلكتروني بالفعل.", invite: "تعذر إرسال الدعوة؛ تحقق من إعداد البريد في Supabase.", profile: "تعذر حفظ ملف الحساب؛ أزيل حساب المصادقة غير المكتمل.", missing: "لم يعد حساب العميل موجوداً.", auth: "تعذر تحديث حالة تسجيل الدخول.", save: "تعذر حفظ حالة الحساب.", access: "إضافة العملاء متاحة لمالك التطبيق فقط." };
  return <>
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-black">العملاء</h1><p className="mt-2 text-sm text-[var(--muted)]">بحث ببيانات الاتصال، مراجعة حالة الحساب، وفتح سجل الطلبات والعناوين.</p></div><span className="text-xs text-[var(--muted)]">{count ?? 0} نتيجة</span></div>
    {params.invited ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">أُرسلت دعوة العميل.</p> : null}
    {params.error ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">{errors[params.error] || "تعذر إتمام الإجراء."}</p> : null}
    {profile.role === "super_admin" ? <form action={inviteCustomerAccount} className="mt-4 grid gap-3 rounded-2xl border border-[var(--line)] p-4 sm:grid-cols-[1fr_1fr_auto]"><label className="grid gap-1 text-sm font-bold">اسم العميل<input name="full_name" required maxLength={100} className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"/></label><label className="grid gap-1 text-sm font-bold">البريد الإلكتروني<input name="email" type="email" required maxLength={254} className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"/></label><button className="self-end rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 text-sm font-bold text-white">إرسال دعوة</button></form> : null}
    <form className="mt-4 grid gap-2 rounded-2xl border border-[var(--line)] p-3 sm:grid-cols-[1fr_12rem_auto]"><input name="q" defaultValue={q} maxLength={80} placeholder="الاسم أو البريد أو الهاتف" className="rounded-xl border border-[var(--line)] px-3 py-2.5 text-sm"/><select name="state" defaultValue={state} className="rounded-xl border border-[var(--line)] px-3 py-2.5 text-sm"><option value="all">كل الحسابات</option><option value="active">نشطة</option><option value="inactive">موقوفة</option></select><button className="rounded-xl bg-[var(--ink)] px-4 py-2.5 text-sm font-bold text-white">بحث</button></form>
    {error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-4 text-sm">تعذر تحميل قائمة العملاء.</p> : data?.length ? <div className="mt-4 grid gap-2">{data.map((customer) => <article key={customer.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-white p-4"><div className="min-w-0"><Link href={`/admin/customers/${customer.id}`} className="font-bold hover:text-[var(--brand-orange)]">{displayText(customer.full_name) || "عميل بدون اسم"}</Link><p className="mt-1 break-all text-xs text-[var(--muted)]">{customer.email}{customer.phone ? ` · ${customer.phone}` : ""}</p><p className="mt-1 text-xs text-[var(--muted)]">انضم {new Date(customer.created_at).toLocaleDateString("ar-EG")}</p></div><div className="flex items-center gap-2"><span className={`rounded-full px-3 py-1 text-xs font-bold ${customer.is_active ? "bg-[#eef5df] text-[#527424]" : "bg-orange-50 text-orange-900"}`}>{customer.is_active ? "نشط" : "موقوف"}</span><form action={setCustomerActive}><input type="hidden" name="customer_id" value={customer.id}/><button name="is_active" value={customer.is_active ? "false" : "true"} className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-bold">{customer.is_active ? "إيقاف" : "إعادة التفعيل"}</button></form></div></article>)}</div> : <p className="mt-5 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لا يوجد عملاء مطابقون للبحث.</p>}
    <div className="mt-5 flex items-center justify-between text-sm"><span>صفحة {page} من {pages}</span><div className="flex gap-2">{page > 1 ? <Link className="rounded-lg border px-3 py-2" href={href(page - 1)}>السابق</Link> : null}{page < pages ? <Link className="rounded-lg border px-3 py-2" href={href(page + 1)}>التالي</Link> : null}</div></div>
  </>;
}

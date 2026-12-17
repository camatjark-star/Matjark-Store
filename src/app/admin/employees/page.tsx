import { requireSuperAdmin } from "@/lib/auth";
import { inviteMarketplaceUser, setEmployeeAdminRole, setEmployeeActive } from "@/app/actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { displayText, roleLabel } from "@/lib/localization";
import { DeleteMerchantAccountButton } from "@/components/admin/delete-merchant-account-button";

export const dynamic = "force-dynamic";

export default async function EmployeesPage({ searchParams }: { searchParams: Promise<{ invited?: string; deleted?: string; error?: string }> }) {
  const { db, profile } = await requireSuperAdmin();
  const params = await searchParams;
  const { data, error } = await db.from("profiles").select("id,full_name,email,role,is_active,created_at").in("role", ["admin", "super_admin", "vendor"]).order("created_at", { ascending: false }).limit(500);
  const admin = createAdminClient();
  const authUsers = admin && data?.length ? await admin.auth.admin.listUsers({ page: 1, perPage: 1000 }) : null;
  const authUserById = new Map((authUsers?.data.users ?? []).map((user) => [user.id, user]));
  const errorMessage: Record<string, string> = {
    setup: "أضف SUPABASE_SERVICE_ROLE_KEY إلى إعدادات الخادم لتفعيل دعوات الحسابات.",
    exists: "يوجد حساب بهذا البريد الإلكتروني بالفعل.",
    invite: "تعذر إرسال دعوة الحساب. تحقق من إعداد البريد الإلكتروني في Supabase.",
    profile: "تعذر ربط حساب المصادقة بملف المستخدم؛ أزيل الحساب غير المكتمل.",
    invalid: "راجع بيانات الدعوة والحساب المحدد.",
    save: "تعذر تحديث صلاحيات الحساب.",
    delete_linked: "لم يُحذف الحساب لوجود متجر أو طلب أو سجل مالي/تشغيلي مرتبط به.",
    delete_missing: "حساب التاجر غير موجود أو حُذف بالفعل.",
    delete_failed: "تعذر حذف الحساب. لم يؤكد النظام اكتمال الحذف.",
  };
  return <>
    <h1 className="text-2xl font-black">الموظفون والتجار</h1>
    <p className="mt-2 text-sm leading-6 text-[var(--muted)]">تُرسل الدعوة عبر Supabase Auth ويُنشأ ملف المستخدم من محفز قاعدة البيانات. دعوة المدير متاحة لمالك التطبيق فقط.</p>
    {params.invited ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">أُرسلت الدعوة وربط الحساب بالدور المحدد.</p> : null}
    {params.deleted ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">حُذف حساب التاجر نهائياً.</p> : null}
    {params.error ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">{errorMessage[params.error] || "تعذر إتمام الإجراء."}</p> : null}
    {profile.role === "super_admin" ? <form action={inviteMarketplaceUser} className="mt-5 grid gap-3 rounded-2xl border border-[var(--line)] p-4 sm:grid-cols-2">
      <h2 className="font-extrabold sm:col-span-2">دعوة حساب جديد</h2>
      <label className="grid gap-1 text-sm font-bold">الاسم<input name="full_name" required maxLength={100} className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"/></label>
      <label className="grid gap-1 text-sm font-bold">البريد الإلكتروني<input name="email" type="email" required maxLength={254} className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"/></label>
      <label className="grid gap-1 text-sm font-bold">نوع الحساب<select name="account_role" className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"><option value="vendor">تاجر</option><option value="admin">موظف إدارة</option></select></label>
      <p className="self-end text-xs leading-5 text-[var(--muted)]">بعد دعوة التاجر، أنشئ متجره من صفحة المتاجر واربطه بحسابه.</p>
      <button className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 font-bold text-white sm:col-span-2">إرسال دعوة آمنة</button>
    </form> : <p className="mt-4 rounded-xl bg-[var(--surface)] p-3 text-xs">عرض فقط. إضافة حسابات الإدارة محصورة بمالك التطبيق.</p>}
    <h2 className="mt-8 text-lg font-black">الحسابات المسجلة</h2>
    {error ? <p className="mt-4 text-sm">تعذر تحميل الحسابات.</p> : data?.length ? <div className="mt-4 grid gap-2">{data.map((person) => {
      const authUser = authUserById.get(person.id);
      return <article key={person.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] p-3"><div><p className="text-sm font-bold">{displayText(person.full_name) || person.email}</p><p className="text-xs text-[var(--muted)]">{person.email} · {roleLabel(person.role)} · {person.is_active ? "نشط" : "موقوف"} · {authUser?.last_sign_in_at ? `آخر دخول ${new Date(authUser.last_sign_in_at).toLocaleString("ar-EG")}` : "لم يسجل الدخول بعد"}</p></div>{profile.role === "super_admin" && person.role !== "super_admin" ? <div className="flex flex-wrap gap-2">{person.role === "admin" ? <form action={setEmployeeAdminRole}><input type="hidden" name="profile_id" value={person.id}/><button name="employee_action" value="revoke" className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-bold">سحب صلاحية الإدارة</button></form> : null}<form action={setEmployeeActive}><input type="hidden" name="profile_id" value={person.id}/><button name="is_active" value={person.is_active ? "false" : "true"} className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-bold">{person.is_active ? "إيقاف الحساب" : "إعادة التفعيل"}</button></form>{person.role === "vendor" ? <DeleteMerchantAccountButton profileId={person.id} name={displayText(person.full_name) || person.email} /> : null}</div> : null}</article>;
    })}</div> : <p className="mt-5 text-sm text-[var(--muted)]">لا توجد حسابات إدارية أو تجارية.</p>}
  </>;
}

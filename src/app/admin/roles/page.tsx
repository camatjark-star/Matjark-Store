import { requireSuperAdmin } from "@/lib/auth";
import { saveStaffPermissions } from "@/app/actions";
import { roleLabel } from "@/lib/localization";

export const dynamic = "force-dynamic";

const permissions = [
  { key: "catalog.manage", label: "إدارة المنتجات والأقسام" },
  { key: "orders.manage", label: "إدارة الطلبات" },
  { key: "customers.manage", label: "إدارة العملاء" },
  { key: "inventory.manage", label: "إدارة المخزون" },
  { key: "marketing.manage", label: "إدارة التسويق والخصومات" },
  { key: "shipping.manage", label: "إدارة مناطق الشحن" },
  { key: "reports.view", label: "عرض التقارير والإحصاءات" },
  { key: "payments.manage", label: "مراجعة المدفوعات" },
  { key: "stores.manage", label: "إدارة بيانات المتاجر" },
  { key: "commissions.manage", label: "إدارة العمولات" },
  { key: "support.manage", label: "إدارة الدعم والشكاوى" },
  { key: "settlements.manage", label: "إدارة التسويات المالية" },
  { key: "system.manage", label: "إدارة إعدادات النظام" },
  { key: "used_listings.manage", label: "مراجعة سوق المستعمل والبلاغات" },
  { key: "drivers.manage", label: "إدارة السائقين ومستنداتهم" },
] as const;

export default async function AdminRolesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { db } = await requireSuperAdmin();
  const params = await searchParams;
  const [{ data: staff, error }, { data: grants }] = await Promise.all([
    db.from("profiles").select("id,full_name,email,role,is_active,staff_permissions_enforced").eq("role", "admin").order("created_at", { ascending: false }).limit(500),
    db.from("staff_permission_grants").select("profile_id,permission_key"),
  ]);
  const grantsByProfile = new Map<string, Set<string>>();
  for (const grant of grants ?? []) {
    const current = grantsByProfile.get(grant.profile_id) ?? new Set<string>();
    current.add(grant.permission_key);
    grantsByProfile.set(grant.profile_id, current);
  }
  return <>
    <h1 className="text-2xl font-black">الأدوار والصلاحيات</h1>
    <p className="mt-2 text-sm leading-6 text-[var(--muted)]">حدّد الصلاحيات التي يحتاجها كل موظف. يحتفظ مالك التطبيق بجميع الصلاحيات.</p>
    <p className="mt-2 rounded-xl bg-[var(--surface)] p-3 text-xs leading-5 text-[var(--muted)]">صلاحية إدارة السائقين مستقلة دائمًا، ولا تُمنح تلقائيًا حتى لحساب الموظف ذي الوصول الإداري الكامل؛ اخترها صراحةً لمن يحتاج رؤية المستندات والمواقع.</p>
    {params.error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">تعذّر حفظ الصلاحيات. تحقّق من الموظف المحدد ثم أعد المحاولة.</p> : null}
    {error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">تعذّر تحميل حسابات الموظفين.</p> : staff?.length ? <div className="mt-5 grid gap-4">{staff.map((person) => {
      const selected = grantsByProfile.get(person.id) ?? new Set<string>();
      const fullAccess = !person.staff_permissions_enforced;
      return <form key={person.id} action={saveStaffPermissions} className="rounded-2xl border border-[var(--line)] bg-white p-5">
        <input type="hidden" name="profile_id" value={person.id} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="font-extrabold">{person.full_name || person.email || "موظف"}</h2><p className="mt-1 text-xs text-[var(--muted)]">{person.email} · {roleLabel(person.role)} · {person.is_active ? "نشط" : "موقوف"}</p></div>
          <select name="access_mode" defaultValue={fullAccess ? "full" : "scoped"} className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm"><option value="scoped">صلاحيات محددة</option><option value="full">وصول إداري كامل</option></select>
        </div>
        <fieldset className="mt-4 grid gap-2 sm:grid-cols-3">
          <legend className="sr-only">نطاقات صلاحيات الموظف</legend>
          {permissions.map((permission) => <label key={permission.key} className="flex items-center gap-2 rounded-lg bg-[var(--surface)] p-3 text-sm"><input type="checkbox" name={permission.key} defaultChecked={selected.has(permission.key)} />{permission.label}</label>)}
        </fieldset>
        <p className="mt-3 text-xs leading-5 text-[var(--muted)]">{fullAccess ? "يملك هذا الحساب حالياً صلاحية إدارية كاملة. اختر صلاحيات محددة لتقييد الوصول." : "تبقى الصفحات والإجراءات خارج النطاقات المحددة متاحة لمالك التطبيق فقط."}</p>
        <button className="mt-4 rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 text-sm font-bold text-white">حفظ الصلاحيات</button>
      </form>;
    })}</div> : <p className="mt-5 rounded-xl bg-[var(--surface)] p-4 text-sm">لا توجد حسابات موظفين إدارية حتى الآن.</p>}
    <section className="mt-8 rounded-2xl border border-[var(--line)] p-5"><h2 className="font-extrabold">حدود الأدوار الأخرى</h2><p className="mt-2 text-sm leading-6 text-[var(--muted)]">يدير التاجر متجره ومنتجاته وطلباته فقط. ويدير العميل حسابه وعناوينه وطلباته. ولا يمكن للموظف تعديل المدفوعات أو إعدادات النظام أو إدارة المتاجر خارج صلاحياته المحددة.</p></section>
  </>;
}

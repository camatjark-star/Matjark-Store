import Link from "next/link";
import { redirect } from "next/navigation";
import { getOptionalUser } from "@/lib/auth";
import { DriverApplicationForm } from "@/components/drivers/driver-application-form";

export const dynamic = "force-dynamic";

export default async function DriverRegisterPage({ searchParams }: { searchParams: Promise<{ submitted?: string; error?: string }> }) {
  const [{ db, user, profile }, query] = await Promise.all([getOptionalUser(), searchParams]);
  if (!user) return <section className="mx-auto max-w-2xl rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-7" dir="rtl"><h1 className="text-2xl font-black">التقديم للعمل كسائق</h1><p className="mt-3 text-sm leading-6 text-[var(--muted)]">سجّل الدخول أو أنشئ حسابًا أولًا، ثم أكمل بيانات السائق وارفع المستندات الآمنة. يبقى الحساب غير مفعل كسائق حتى موافقة الإدارة.</p><div className="mt-5 flex flex-wrap gap-2"><Link href="/register?next=%2Fdriver%2Fregister" className="min-h-11 rounded-xl bg-[var(--brand-orange)] px-4 py-3 text-sm font-bold text-white">إنشاء حساب</Link><Link href="/login?next=%2Fdriver%2Fregister" className="min-h-11 rounded-xl border border-[var(--line)] px-4 py-3 text-sm font-bold">تسجيل الدخول</Link></div></section>;
  if (!profile) return <section className="mx-auto max-w-2xl rounded-2xl border border-red-200 bg-white p-5 sm:p-7" dir="rtl"><h1 className="text-2xl font-black">تعذر التحقق من الحساب</h1><p role="alert" className="mt-3 text-sm leading-6 text-[var(--muted)]">لم نتمكن من تحميل بيانات الحساب. أعد المحاولة أو سجّل الدخول من جديد.</p><Link href="/login?next=%2Fdriver%2Fregister" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[var(--brand-orange)] px-4 font-bold text-white">تسجيل الدخول مجددًا</Link></section>;
  if (!profile.is_active) redirect("/login?denied=inactive&next=%2Fdriver%2Fregister");
  if (profile.role === "driver") redirect("/driver");
  if (profile.role !== "customer") {
    const accountType = profile.role === "vendor" ? "حساب تاجر" : profile.role === "admin" || profile.role === "super_admin" ? "حساب إدارة" : "نوع الحساب الحالي";
    return (
      <section className="mx-auto max-w-2xl rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-7" dir="rtl">
        <h1 className="text-2xl font-black">التقديم كسائق</h1>
        <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
          أنت مسجل حاليًا باستخدام {accountType}. لا يمكن تحويل هذا الحساب إلى سائق حتى لا نفقد صلاحياته الحالية. سجّل الدخول بحساب عميل أو أنشئ حساب عميل، ثم سيُفتح نموذج بيانات السائق تلقائيًا.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/login?next=%2Fdriver%2Fregister" className="inline-flex min-h-11 items-center rounded-xl bg-[var(--brand-orange)] px-4 font-bold text-white">
            الدخول بحساب عميل
          </Link>
          <Link href="/register?next=%2Fdriver%2Fregister" className="inline-flex min-h-11 items-center rounded-xl border border-[var(--line)] px-4 font-bold">
            إنشاء حساب عميل للتقديم
          </Link>
          <Link href="/store" className="inline-flex min-h-11 items-center rounded-xl border border-[var(--line)] px-4 font-bold">
            العودة إلى المتجر
          </Link>
        </div>
      </section>
    );
  }
  const { data: application, error: applicationError } = await db.from("driver_applications").select("id,full_name,phone,email,governorate,district,home_address,vehicle_type,vehicle_model,plate_number,work_areas,status,review_note,created_at").eq("applicant_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (applicationError) {
    console.error("Could not load driver application", { code: applicationError.code });
    return <section className="mx-auto max-w-2xl rounded-2xl border border-red-200 bg-white p-5 sm:p-7" dir="rtl"><h1 className="text-2xl font-black">بيانات التقديم غير متاحة</h1><p role="alert" className="mt-3 text-sm leading-6 text-[var(--muted)]">تعذر تحميل نموذج السائق من قاعدة البيانات. لم نحفظ أي بيانات. أعد المحاولة لاحقًا أو تواصل مع الدعم إذا استمرت المشكلة.</p><Link href="/driver/register" className="mt-5 inline-flex min-h-11 items-center rounded-xl border border-[var(--line)] px-4 font-bold">إعادة المحاولة</Link></section>;
  }
  if (application && application.status !== "needs_info" && application.status !== "rejected") {
    return <section className="mx-auto max-w-2xl rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-7">
      <h1 className="text-2xl font-black">طلب الانضمام كسائق</h1>
      <p className="mt-3 rounded-xl bg-[var(--surface)] p-4 text-sm leading-6">{application.status === "approved" ? "تم قبول طلبك. يمكنك فتح بوابة السائق." : "تم استلام طلبك وهو قيد المراجعة. ستصلك رسالة عند تحديث الحالة."}</p>
      {application.status === "approved" ? <Link href="/driver" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-[var(--brand-orange)] px-4 font-bold text-white">فتح بوابة السائق</Link> : null}
      <p className="mt-4 text-xs text-[var(--muted)]">أُرسل الطلب في {new Date(application.created_at).toLocaleDateString("ar-EG")}</p>
    </section>;
  }
  return <section className="mx-auto max-w-3xl rounded-2xl border border-[var(--line)] bg-white p-5 sm:p-7">
    <Link href="/account" className="text-sm font-bold text-[var(--brand-orange)]">العودة إلى حسابي</Link>
    <h1 className="mt-3 text-2xl font-black">{application?.status === "needs_info" ? "استكمال طلب السائق" : "التقديم للعمل كسائق"}</h1>
    <p className="mt-2 text-sm leading-6 text-[var(--muted)]">أكمل بياناتك ومناطق العمل وارفع المستندات المطلوبة. لن تتمكن من استقبال الطلبات قبل مراجعة الإدارة والموافقة على حسابك.</p>
    {application?.status === "needs_info" ? <p className="mt-4 rounded-xl bg-orange-50 p-3 text-sm leading-6">ملاحظة الإدارة: {application.review_note || "يرجى استكمال المعلومات المطلوبة."}</p> : null}
    {query.submitted ? <p role="status" className="mt-4 rounded-xl bg-[#eef5df] p-3 text-sm">تم إرسال طلبك للمراجعة.</p> : null}
    {query.error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">تعذر إرسال الطلب. راجع البيانات والمستندات أو تواصل مع الدعم إذا كان رقم الهاتف مستخدمًا في طلب آخر.</p> : null}
    <div className="mt-5"><DriverApplicationForm userId={user.id} email={user.email || application?.email || ""} applicationId={application?.status === "needs_info" ? application.id : crypto.randomUUID()} initial={application?.status === "needs_info" ? application : undefined} /></div>
  </section>;
}

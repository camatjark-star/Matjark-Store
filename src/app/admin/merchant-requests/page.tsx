import { requireSuperAdmin } from "@/lib/auth";
import { reviewMerchantApplication } from "@/app/actions";
import { statusLabel } from "@/lib/localization";

export const dynamic = "force-dynamic";

export default async function MerchantRequestsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { db } = await requireSuperAdmin("/admin/merchant-requests");
  const [query, params] = await Promise.all([
    db.from("merchant_applications").select("id,owner_name,email,phone,store_name,description,store_address,commercial_register,tax_number,national_id_front_path,national_id_back_path,logo_url,cover_url,status,review_note,submitted_at,owner_id").order("created_at", { ascending: false }).limit(100),
    searchParams,
  ]);
  const { data, error } = query;
  const applications = await Promise.all((data ?? []).map(async (application) => {
    const paths = [application.national_id_front_path, application.national_id_back_path].filter((path): path is string => Boolean(path));
    const signed = await Promise.all(paths.map(async (path) => {
      const { data: file } = await db.storage.from("vendor-documents").createSignedUrl(path, 300);
      return file?.signedUrl ?? null;
    }));
    return { ...application, urls: signed.filter((url): url is string => Boolean(url)) };
  }));
  return <>
    <h1 className="text-2xl font-black">طلبات انضمام التجار</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">راجع بيانات المتجر والمستندات قبل اتخاذ قرار الاعتماد.</p>
    {params.error ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر تنفيذ الإجراء. أضف ملاحظة عند طلب الاستكمال أو الرفض.</p> : null}
    {error ? <p className="mt-4 text-sm text-[var(--muted)]">تعذر تحميل الطلبات.</p> : applications.length ? <div className="mt-5 grid gap-3">{applications.map((application) => <article key={application.id} className="rounded-2xl border border-[var(--line)] p-4">
      <div className="flex flex-wrap justify-between gap-2"><div><h2 className="font-extrabold">{application.store_name} · {application.owner_name}</h2><p className="mt-1 text-xs text-[var(--muted)]">{application.email} · {application.phone}</p></div><span className="rounded-full bg-[var(--surface)] px-3 py-1 text-xs font-bold">{statusLabel(application.status)}</span></div>
      <p className="mt-3 text-sm leading-6">{application.description || "دون وصف"}</p>
      <p className="mt-1 text-sm text-[var(--muted)]">{application.store_address} · السجل التجاري: {application.commercial_register || "—"} · الرقم الضريبي: {application.tax_number || "—"}</p>
      {application.review_note ? <p className="mt-2 rounded-lg bg-orange-50 p-2 text-sm">ملاحظة الإدارة: {application.review_note}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">{application.urls.map((url, index) => <a key={url} href={url} target="_blank" rel="noreferrer" className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-bold">عرض مستند الهوية {index + 1}</a>)}</div>
      {["pending", "under_review", "needs_changes"].includes(application.status) ? <form action={reviewMerchantApplication} className="mt-4 grid gap-2 rounded-xl bg-[var(--surface)] p-3 sm:grid-cols-[1fr_auto_auto]"><input type="hidden" name="application_id" value={application.id}/><input name="review_note" placeholder="ملاحظة للمتقدم (إلزامية للاستكمال أو الرفض)" className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm"/><select name="review_action" className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm"><option value="under_review">بدء المراجعة</option><option value="needs_changes">طلب استكمال</option><option value="rejected">رفض الطلب</option></select><button className="rounded-lg bg-[var(--brand-orange)] px-4 py-2 text-sm font-bold text-white">تحديث الحالة</button><button name="approve_application" value="1" className="rounded-lg bg-[#698d32] px-4 py-2 text-sm font-bold text-white sm:col-span-3">الموافقة وإنشاء المتجر</button></form> : null}
    </article>)}</div> : <p className="mt-5 rounded-xl border border-dashed border-[var(--line)] p-8 text-center text-sm text-[var(--muted)]">لا توجد طلبات انضمام حتى الآن.</p>}
  </>;
}

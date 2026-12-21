import { updateDriverProfile } from "@/app/actions";
import { requireDriver } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function DriverProfilePage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const [{ db, user }, query] = await Promise.all([requireDriver("/driver/profile"), searchParams]);
  const { data, error } = await db.from("driver_profiles").select("phone,governorate,district,home_address,vehicle_type,vehicle_model,plate_number,work_areas").eq("user_id", user.id).maybeSingle();
  if (error || !data) throw error || new Error("Driver profile unavailable");
  return <section className="mx-auto max-w-3xl"><h1 className="text-2xl font-black">ملفي كسائق</h1><p className="mt-2 text-sm text-[var(--muted)]">بياناتك ومناطق العمل التي تستخدم عند إسناد الطلبات.</p>{query.saved ? <p role="status" className="mt-4 rounded-xl bg-[#eef5df] p-3 text-sm">تم حفظ الملف.</p> : null}{query.error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">تعذر حفظ الملف. تحقق من صحة القيم.</p> : null}
    <form action={updateDriverProfile} className="mt-5 grid gap-3 rounded-2xl border border-[var(--line)] bg-white p-4 sm:grid-cols-2 sm:p-5">
      <Field label="الهاتف" name="phone" defaultValue={data.phone} type="tel" required/><Field label="المحافظة" name="governorate" defaultValue={data.governorate} required/>
      <Field label="المنطقة أو الحي" name="district" defaultValue={data.district} required/><Field label="العنوان" name="home_address" defaultValue={data.home_address} required/>
      <label className="grid gap-1 text-sm font-bold">نوع المركبة<select name="vehicle_type" defaultValue={data.vehicle_type} className="min-h-11 rounded-lg border border-[var(--line)] px-3 font-normal"><option value="motorcycle">دراجة نارية</option><option value="car">سيارة</option><option value="van">سيارة نقل</option><option value="bicycle">دراجة</option><option value="other">أخرى</option></select></label>
      <Field label="موديل المركبة" name="vehicle_model" defaultValue={data.vehicle_model} required/><Field label="رقم اللوحة" name="plate_number" defaultValue={data.plate_number} required/>
      <label className="grid gap-1 text-sm font-bold sm:col-span-2">مناطق العمل<textarea name="work_areas" defaultValue={(data.work_areas || []).join("، ")} required className="min-h-20 rounded-lg border border-[var(--line)] p-3 font-normal"/></label>
      <button className="min-h-11 rounded-xl bg-[var(--brand-orange)] px-4 py-2 font-bold text-white sm:col-span-2">حفظ الملف</button>
    </form>
  </section>;
}

function Field(props: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string }) { const { label, ...input } = props; return <label className="grid gap-1 text-sm font-bold">{label}<input className="min-h-11 rounded-lg border border-[var(--line)] px-3 font-normal" {...input}/></label>; }

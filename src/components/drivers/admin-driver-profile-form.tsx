import { adminUpdateDriverProfile } from "@/app/actions";

export type EditableDriverProfile = { userId: string; phone: string; governorate: string; district: string; homeAddress: string; vehicleType: string; vehicleModel: string; plateNumber: string; workAreas: string[] };

export function AdminDriverProfileForm({ profile }: { profile: EditableDriverProfile }) {
  return <details className="mt-5 rounded-2xl border border-[var(--line)] bg-white p-4"><summary className="cursor-pointer font-extrabold">تعديل بيانات السائق ومناطق العمل</summary><form action={adminUpdateDriverProfile} className="mt-4 grid gap-3 sm:grid-cols-2">
    <input type="hidden" name="driver_id" value={profile.userId}/>
    <Field label="الهاتف" name="phone" defaultValue={profile.phone} required type="tel"/>
    <Field label="المحافظة" name="governorate" defaultValue={profile.governorate} required/>
    <Field label="المنطقة أو الحي" name="district" defaultValue={profile.district} required/>
    <Field label="العنوان" name="home_address" defaultValue={profile.homeAddress} required/>
    <label className="grid gap-1 text-sm font-bold">نوع المركبة<select name="vehicle_type" defaultValue={profile.vehicleType} className="min-h-11 rounded-lg border border-[var(--line)] px-3 font-normal"><option value="motorcycle">دراجة نارية</option><option value="car">سيارة</option><option value="van">سيارة نقل</option><option value="bicycle">دراجة</option><option value="other">أخرى</option></select></label>
    <Field label="موديل المركبة" name="vehicle_model" defaultValue={profile.vehicleModel} required/>
    <Field label="رقم اللوحة" name="plate_number" defaultValue={profile.plateNumber} required/>
    <label className="grid gap-1 text-sm font-bold sm:col-span-2">مناطق العمل<textarea name="work_areas" defaultValue={profile.workAreas.join("، ")} required className="min-h-20 rounded-lg border border-[var(--line)] p-3 font-normal"/></label>
    <button className="min-h-11 rounded-xl bg-[var(--brand-orange)] px-4 py-2 font-bold text-white sm:col-span-2">حفظ تعديلات الإدارة</button>
  </form></details>;
}

function Field(props: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string }) { const { label, ...input } = props; return <label className="grid gap-1 text-sm font-bold">{label}<input className="min-h-11 rounded-lg border border-[var(--line)] px-3 font-normal" {...input}/></label>; }

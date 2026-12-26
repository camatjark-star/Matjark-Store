import { saveNotificationPreferences } from "@/app/actions";

const labels: Record<string, string> = {
  marketing_offers: "العروض والخصومات التسويقية",
  order_updates: "تحديثات الطلبات",
  payment_updates: "إشعارات الدفع",
  support_updates: "رسائل الدعم الفني",
  important: "التنبيهات المهمة للحساب",
  used_market_updates: "استفسارات سوق المستعمل وإعلاناتي",
};

export function NotificationPreferencesForm({
  values,
}: {
  values: Array<{ category: string; push_enabled: boolean; marketing_consent: boolean }>;
}) {
  const allowed = ["marketing_offers", "order_updates", "payment_updates", "support_updates", "important", "used_market_updates"];
  const preference = new Map(values.map((value) => [value.category, value]));
  return <form action={saveNotificationPreferences} className="mt-5 rounded-2xl border border-[var(--line)] p-4">
    <h2 className="text-lg font-black">إعدادات إشعارات المتجر</h2>
    <p className="mt-1 text-xs text-[var(--muted)]">تغيير إشعارات الهاتف لا يحذف رسائل صندوق الوارد. البريد الإلكتروني غير مفعّل حالياً.</p>
    <div className="mt-3 grid gap-2 sm:grid-cols-2">
      {allowed.map((category) => {
        const current = preference.get(category);
        return <label key={category} className="flex items-center gap-3 rounded-xl bg-[var(--surface)] p-3 text-sm">
          <input type="checkbox" name={`push_${category}`} defaultChecked={current?.push_enabled ?? category !== "marketing_offers"} />
          <span>{labels[category] || category}</span>
        </label>;
      })}
    </div>
    <label className="mt-3 flex items-center gap-3 rounded-xl border border-[var(--line)] p-3 text-sm">
      <input type="checkbox" name="marketing_consent" defaultChecked={preference.get("marketing_offers")?.marketing_consent ?? false} />
      أوافق على استقبال العروض التسويقية والإعلانات من متجرك.
    </label>
    <button className="mt-4 rounded-xl bg-[var(--brand-orange)] px-4 py-2.5 text-sm font-bold text-white">حفظ الإعدادات</button>
  </form>;
}

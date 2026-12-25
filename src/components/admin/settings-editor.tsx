"use client";

import { useState } from "react";
import { saveAppSetting } from "@/app/actions";
import { ImageUploadField } from "@/components/media/image-upload-field";

type Setting = { key: string; value: unknown; updated_at: string };
const tabs = [
  { id: "general", title: "عامة", prefixes: ["general"] },
  { id: "store", title: "المتجر", prefixes: ["store"] },
  { id: "orders", title: "الطلبات", prefixes: ["orders"] },
  { id: "payments", title: "الدفع", prefixes: ["payments"] },
  { id: "shipping", title: "التوصيل", prefixes: ["shipping", "delivery"] },
  { id: "commissions", title: "العمولات", prefixes: ["commissions"] },
  { id: "notifications", title: "الإشعارات", prefixes: ["notifications"] },
  { id: "seo", title: "SEO والفهرسة", prefixes: ["seo"] },
  { id: "contact", title: "التواصل", prefixes: ["contact"] },
];

const labels: Record<string, string> = {
  "delivery.merchant_driver_management_enabled": "إتاحة إدارة سائقي المتجر",
  "delivery.platform_offer_timeout_seconds": "مهلة قبول عرض سائق المنصة (ثانية)",
  "general.app_name": "اسم التطبيق", "general.description": "وصف التطبيق", "general.logo_url": "رابط الشعار", "general.icon_url": "رابط الأيقونة",
  "general.email": "البريد الإلكتروني", "general.phone": "رقم الهاتف", "general.whatsapp": "واتساب", "general.address": "العنوان",
  "general.currency": "العملة", "general.language": "اللغة", "general.timezone": "المنطقة الزمنية",
  "store.customer_registration": "السماح بتسجيل العملاء", "store.merchant_registration": "السماح بتسجيل التجار", "store.merchant_applications": "تفعيل طلبات الانضمام",
  "store.product_auto_publish": "نشر المنتجات تلقائياً", "store.featured_products": "تفعيل المنتجات المميزة",
  "orders.minimum_order_amount": "الحد الأدنى للطلب", "orders.allow_cancellation": "السماح بإلغاء الطلب", "orders.require_confirmation": "تأكيد الطلب من المتجر",
  "orders.multi_store_checkout": "السماح بطلب من عدة متاجر", "orders.return_policy": "سياسة الاسترجاع", "orders.invoice_prefix": "بادئة رقم الفاتورة",
  "payments.cash.enabled": "تفعيل الدفع عند الاستلام", "payments.cash.display_name": "الاسم الظاهر", "payments.cash.description": "الوصف", "payments.cash.account": "رقم الحساب أو المحفظة", "payments.cash.account_name": "اسم صاحب الحساب", "payments.cash.instructions": "تعليمات الدفع", "payments.cash.qr_url": "صورة رمز QR", "payments.cash.sort_order": "ترتيب الظهور",
  "payments.vodafone_cash.enabled": "تفعيل فودافون كاش", "payments.vodafone_cash.display_name": "الاسم الظاهر", "payments.vodafone_cash.description": "الوصف", "payments.vodafone_cash.account": "رقم المحفظة", "payments.vodafone_cash.account_name": "اسم صاحب المحفظة", "payments.vodafone_cash.instructions": "تعليمات الدفع", "payments.vodafone_cash.qr_url": "صورة رمز QR", "payments.vodafone_cash.sort_order": "ترتيب الظهور",
  "payments.instapay.enabled": "تفعيل إنستاباي", "payments.instapay.display_name": "الاسم الظاهر", "payments.instapay.description": "الوصف", "payments.instapay.account": "حساب التحويل", "payments.instapay.account_name": "اسم صاحب الحساب", "payments.instapay.instructions": "تعليمات الدفع", "payments.instapay.qr_url": "صورة رمز QR", "payments.instapay.sort_order": "ترتيب الظهور",
  "shipping.enabled": "تفعيل التوصيل", "shipping.default_fee": "تكلفة التوصيل الافتراضية", "shipping.delivery_fee_mode": "طريقة احتساب رسوم التوصيل", "shipping.free_shipping_enabled": "تفعيل التوصيل المجاني", "shipping.free_shipping_minimum": "حد التوصيل المجاني", "shipping.eta_days_min": "أقل مدة توصيل بالأيام", "shipping.eta_days_max": "أقصى مدة توصيل بالأيام", "shipping.max_orders_per_day": "الحد اليومي للطلبات (0 بلا حد)", "shipping.paid_by": "جهة تحمل تكلفة التوصيل",
  "commissions.platform_rate": "عمولة المنصة (%)", "commissions.calculation_basis": "أساس احتساب العمولة", "commissions.settlement_cycle": "دورة التسوية",
  "notifications.enabled": "تفعيل الإشعارات", "notifications.customer_orders": "إشعارات طلبات العملاء", "notifications.merchant_orders": "إشعارات طلبات التجار", "notifications.payment_updates": "إشعارات الدفع",
  "seo.title": "عنوان الموقع", "seo.description": "وصف الموقع", "seo.og_image": "رابط صورة المشاركة", "seo.keywords": "الكلمات المفتاحية", "seo.indexing": "السماح بالفهرسة",
  "contact.phone": "الهاتف", "contact.whatsapp": "واتساب", "contact.email": "البريد الإلكتروني", "contact.facebook": "فيسبوك", "contact.instagram": "إنستغرام", "contact.tiktok": "تيك توك", "contact.address": "العنوان", "contact.working_hours": "ساعات العمل",
};

function valueForInput(value: unknown) {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}

function inputType(key: string, value: unknown) {
  if (typeof value === "boolean") return "boolean";
  if (typeof value === "number") return "number";
  return "string";
}

export function SettingsEditor({ settings, canEdit, tab = "general", saved = false, error = false }: { settings: Setting[]; canEdit: boolean; tab?: string; saved?: boolean; error?: boolean }) {
  const initialTab = tabs.some((item) => item.id === tab) ? tab : "general";
  const [active, setActive] = useState(initialTab);
  const activeTab = tabs.find((item) => item.id === active) ?? tabs[0];
  const grouped = settings.reduce<Record<string, Setting[]>>((result, setting) => {
    const prefix = setting.key.split(".")[0];
    result[prefix] = [...(result[prefix] ?? []), setting];
    return result;
  }, {});
  const visible = activeTab.prefixes.flatMap((prefix) => grouped[prefix] ?? []).filter((setting) => labels[setting.key]);
  const paymentGroups = active === "payments" ? ["cash", "vodafone_cash", "instapay"] : [];

  return <div className="mt-5">
    <div role="tablist" aria-label="أقسام الإعدادات" className="thin-scrollbar flex gap-2 overflow-x-auto pb-2">
      {tabs.map((item) => <button key={item.id} type="button" role="tab" aria-selected={active === item.id} onClick={() => setActive(item.id)} className={`shrink-0 rounded-xl px-4 py-2.5 text-sm font-bold ${active === item.id ? "bg-[var(--ink)] text-white" : "border border-[var(--line)] bg-white text-[var(--muted)]"}`}>{item.title}</button>)}
    </div>
    {saved ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم حفظ الإعدادات.</p> : null}
    {error ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm text-orange-900">تعذر حفظ الإعداد. راجع القيمة وحاول مجدداً.</p> : null}
    {!canEdit ? <p className="mt-3 rounded-xl bg-orange-50 p-3 text-sm text-orange-900">التعديل متاح لمالك التطبيق فقط.</p> : null}
    {paymentGroups.length ? <div className="mt-4 grid gap-4">{paymentGroups.map((method) => <section key={method} className="grid gap-3 rounded-2xl border border-[var(--line)] bg-white p-4 sm:grid-cols-2"><h2 className="font-extrabold sm:col-span-2">{method === "cash" ? "الدفع عند الاستلام" : method === "vodafone_cash" ? "فودافون كاش" : "إنستاباي"}</h2>{visible.filter((setting) => setting.key.startsWith(`payments.${method}.`)).map((setting) => <SettingField key={setting.key} setting={setting} canEdit={canEdit} tab={active} />)}</section>)}</div> : visible.length ? <section role="tabpanel" className="mt-4 grid gap-3 rounded-2xl border border-[var(--line)] bg-white p-4 sm:grid-cols-2">{visible.map((setting) => <SettingField key={setting.key} setting={setting} canEdit={canEdit} tab={active} />)}</section> : <p className="mt-4 rounded-2xl border border-dashed border-[var(--line)] p-6 text-sm text-[var(--muted)]">لا توجد إعدادات لهذا القسم.</p>}
  </div>;
}

function SettingField({ setting, canEdit, tab }: { setting: Setting; canEdit: boolean; tab: string }) {
  const kind = inputType(setting.key, setting.value);
  const current = valueForInput(setting.value);
  const isQrImage = setting.key.endsWith(".qr_url");
  const [uploading, setUploading] = useState(false);
  const multiline = ["general.description", "orders.return_policy", "notifications.enabled", "seo.description", "seo.keywords", "contact.address", "contact.working_hours"].includes(setting.key);
  const selectOptions = setting.key === "general.language" ? [["ar", "العربية"]] : setting.key === "shipping.delivery_fee_mode" ? [["single_per_order", "رسوم توصيل واحدة للطلب بالكامل"], ["per_store", "رسوم منفصلة لكل متجر"]] : setting.key === "shipping.paid_by" ? [["customer", "العميل"], ["platform", "المنصة"], ["merchant", "المتجر"]] : setting.key === "commissions.calculation_basis" ? [["delivered_subtotal", "قيمة الطلب بعد التسليم"], ["paid_amount", "المبلغ المحصل"]] : setting.key === "commissions.settlement_cycle" ? [["weekly", "أسبوعي"], ["biweekly", "كل أسبوعين"], ["monthly", "شهري"]] : null;
  const integerSetting = ["shipping.eta_days_min", "shipping.eta_days_max", "shipping.max_orders_per_day", "delivery.platform_offer_timeout_seconds"].includes(setting.key);
  return <form action={saveAppSetting} className="grid min-w-0 gap-2 rounded-xl bg-[var(--surface)] p-3">
    <input type="hidden" name="key" value={setting.key} /><input type="hidden" name="kind" value={kind} /><input type="hidden" name="tab" value={tab} />
    {!isQrImage ? <label className="text-sm font-bold" htmlFor={`setting-${setting.key}`}>{labels[setting.key]}</label> : null}
    {isQrImage ? <ImageUploadField name="value" fieldId={`setting-${setting.key}`} label={labels[setting.key]} purpose="payment-qr" defaultValue={current} disabled={!canEdit} onBusyChange={setUploading} />
      : kind === "boolean" ? <select id={`setting-${setting.key}`} name="value" defaultValue={current} disabled={!canEdit} className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm"><option value="true">مفعّل</option><option value="false">متوقف</option></select>
      : selectOptions ? <select id={`setting-${setting.key}`} name="value" defaultValue={current} disabled={!canEdit} className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm">{selectOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      : multiline ? <textarea id={`setting-${setting.key}`} name="value" rows={3} defaultValue={current} maxLength={500} disabled={!canEdit} className="min-w-0 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm disabled:bg-gray-100" />
      : <input id={`setting-${setting.key}`} name="value" type={kind === "number" ? "number" : "text"} step={kind === "number" ? integerSetting ? "1" : "any" : undefined} dir={setting.key.endsWith(".account") || setting.key.endsWith(".phone") || setting.key.endsWith(".email") || setting.key.endsWith(".url") ? "ltr" : undefined} defaultValue={current} maxLength={500} disabled={!canEdit} className="min-w-0 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm disabled:bg-gray-100" />}
    {setting.key === "shipping.delivery_fee_mode" ? <p className="text-xs leading-5 text-[var(--muted)]">الخيار الأول يحتسب رسماً واحداً للطلب متعدد المتاجر، ويستخدم المنطقة العامة للمدينة أو الرسم الافتراضي. الخيار الثاني يحتسب رسماً لكل متجر ويستخدم مناطق المتاجر.</p> : null}
    {setting.key === "delivery.platform_offer_timeout_seconds" ? <p className="text-xs leading-5 text-[var(--muted)]">المهلة بين 15 و180 ثانية. يعيد النظام توزيع الطلب بعد انتهائها، ويعمل فحص الانتهاء كل 10 ثوانٍ.</p> : null}
    {canEdit ? <button disabled={uploading} className="w-fit rounded-lg bg-[var(--brand-orange)] px-3 py-2 text-xs font-bold text-white disabled:cursor-wait disabled:opacity-60">{uploading ? "جارٍ رفع الصورة…" : "حفظ"}</button> : null}
  </form>;
}

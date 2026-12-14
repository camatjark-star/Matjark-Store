import { t, type TranslationKey } from "@/i18n";

const statusLabels: Record<string, string> = {
  accepted: "مقبول",
  active: "نشط",
  approved: "معتمد",
  archived: "مؤرشف",
  draft: "مسودة",
  cancelled: "ملغي",
  canceled: "ملغي",
  completed: "مكتمل",
  delivered: "تم التسليم",
  failed: "فشل",
  inactive: "غير نشط",
  needs_changes: "مطلوب استكمال",
  open: "مفتوح",
  out_for_delivery: "خرج للتوصيل",
  paid: "مدفوع",
  partially_refunded: "مسترد جزئياً",
  pending: "قيد الانتظار",
  preparing: "قيد التجهيز",
  processing: "قيد التنفيذ",
  ready: "جاهز",
  refunded: "مسترد",
  rejected: "مرفوض",
  shipped: "تم الشحن",
  under_review: "قيد المراجعة",
  unpaid: "غير مدفوع",
};

const paymentMethodLabels: Record<string, string> = {
  apple_pay: "أبل باي",
  bank_transfer: "تحويل بنكي",
  cash: "نقداً",
  cash_on_delivery: "الدفع عند الاستلام",
  card: "بطاقة بنكية",
  cod: "الدفع عند الاستلام",
  google_pay: "جوجل باي",
  instapay: "إنستاباي",
  myfatoorah: "بوابة ماي فاتورة",
  online: "دفع إلكتروني",
  stripe: "بوابة سترايب",
  vodafone_cash: "محفظة فودافون كاش",
  other: "طريقة دفع أخرى",
};

const roleLabels: Record<string, string> = {
  admin: "مدير",
  customer: "عميل",
  driver: "سائق",
  guest: "ضيف",
  merchant: "تاجر",
  vendor: "تاجر",
  super_admin: "مالك التطبيق",
};

const financeEntryLabels: Record<string, string> = {
  order_accrual: "استحقاق طلب",
  commission: "عمولة",
  adjustment: "تعديل",
  reversal: "عكس قيد",
  payout: "تسوية مدفوعة",
};

const escapedUnicode = /\\u[0-9a-f]{4}/gi;
const arabic = /[\u0600-\u06ff]/;

export function displayText(value: string | null | undefined): string {
  if (!value) return "";
  const escapes = value.match(escapedUnicode);
  if (!escapes || escapes.length < 2) return value;
  const decoded = value.replace(escapedUnicode, (escape) => String.fromCharCode(Number.parseInt(escape.slice(2), 16)));
  return arabic.test(decoded) ? decoded : value;
}

export function statusLabel(value: string, locale?: string): string {
  const normalized = value.trim().toLowerCase();
  const orderStatuses: Record<string, TranslationKey> = {
    pending: "orderStatus.pending", accepted: "orderStatus.accepted", preparing: "orderStatus.preparing", ready: "orderStatus.ready",
    shipped: "orderStatus.shipped", out_for_delivery: "orderStatus.out_for_delivery", delivery_failed: "orderStatus.delivery_failed", delivered: "orderStatus.delivered", completed: "orderStatus.completed", rejected: "orderStatus.rejected",
    cancelled: "orderStatus.cancelled", canceled: "orderStatus.canceled", refunded: "paymentStatus.refunded", partially_refunded: "paymentStatus.partially_refunded",
  };
  const commonStatuses: Record<string, TranslationKey> = {
    active: "status.active", inactive: "status.inactive", approved: "status.approved", archived: "status.archived", draft: "status.draft", open: "status.open",
    processing: "status.processing", under_review: "status.under_review", needs_changes: "status.needs_changes", new: "status.new", resolved: "status.resolved",
    closed: "status.closed", waiting_customer: "status.waiting_customer", in_progress: "status.in_progress", preview: "status.preview", posted: "status.posted",
    suspended: "status.suspended", paid: "paymentStatus.paid", unpaid: "paymentStatus.unpaid",
    failed: "paymentStatus.failed", rejected: "paymentStatus.rejected",
  };
  const key = orderStatuses[normalized] ?? commonStatuses[normalized];
  return key ? t(key, { locale }) : statusLabels[normalized] ?? financeEntryLabels[normalized] ?? (/[\u0600-\u06ff]/.test(value) ? displayText(value) : t("status.unknown", { locale }));
}

export function paymentStatusLabel(value: string, locale?: string): string {
  const normalized = value.trim().toLowerCase();
  const keys: Record<string, TranslationKey> = {
    pending: "paymentStatus.pending", unpaid: "paymentStatus.unpaid", paid: "paymentStatus.paid",
    failed: "paymentStatus.failed", rejected: "paymentStatus.rejected", refunded: "paymentStatus.refunded",
    partially_refunded: "paymentStatus.partially_refunded",
  };
  const key = keys[normalized];
  return key ? t(key, { locale }) : t("paymentStatus.unknown", { locale });
}

export function paymentMethodLabel(value: string, locale?: string): string {
  const normalized = value.trim().toLowerCase();
  const keys: Record<string, TranslationKey> = {
    apple_pay: "paymentMethod.apple_pay", bank_transfer: "paymentMethod.bank_transfer", cash: "paymentMethod.cash", cash_on_delivery: "paymentMethod.cash_on_delivery",
    card: "paymentMethod.card", cod: "paymentMethod.cod", google_pay: "paymentMethod.google_pay", instapay: "paymentMethod.instapay",
    myfatoorah: "paymentMethod.myfatoorah", online: "paymentMethod.online", stripe: "paymentMethod.stripe", vodafone_cash: "paymentMethod.vodafone_cash", other: "paymentMethod.other",
  };
  const key = keys[normalized];
  return key ? t(key, { locale }) : paymentMethodLabels[normalized] ?? t("paymentMethod.other", { locale });
}

export function roleLabel(value: string, locale?: string): string {
  const normalized = value.trim().toLowerCase();
  const keys: Record<string, TranslationKey> = {
    admin: "role.admin", customer: "role.customer", driver: "role.driver", guest: "role.guest", merchant: "role.merchant", vendor: "role.vendor", super_admin: "role.super_admin",
  };
  const key = keys[normalized];
  return key ? t(key, { locale }) : roleLabels[normalized] ?? t("role.unknown", { locale });
}

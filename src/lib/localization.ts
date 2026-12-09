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
  apple_pay: "Apple Pay",
  bank_transfer: "تحويل بنكي",
  cash: "نقداً",
  cash_on_delivery: "الدفع عند الاستلام",
  card: "بطاقة بنكية",
  cod: "الدفع عند الاستلام",
  google_pay: "Google Pay",
  instapay: "InstaPay",
  myfatoorah: "بوابة ماي فاتورة",
  online: "دفع إلكتروني",
  stripe: "بوابة Stripe",
  vodafone_cash: "محفظة فودافون كاش",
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

const escapedUnicode = /\\u[0-9a-f]{4}/gi;
const arabic = /[\u0600-\u06ff]/;

export function displayText(value: string | null | undefined): string {
  if (!value) return "";
  const escapes = value.match(escapedUnicode);
  if (!escapes || escapes.length < 2) return value;
  const decoded = value.replace(escapedUnicode, (escape) => String.fromCharCode(Number.parseInt(escape.slice(2), 16)));
  return arabic.test(decoded) ? decoded : value;
}

export function statusLabel(value: string): string {
  const normalized = value.trim().toLowerCase();
  return statusLabels[normalized] ?? displayText(value);
}

export function paymentMethodLabel(value: string): string {
  const normalized = value.trim().toLowerCase();
  return paymentMethodLabels[normalized] ?? displayText(value);
}

export function roleLabel(value: string): string {
  const normalized = value.trim().toLowerCase();
  return roleLabels[normalized] ?? displayText(value);
}

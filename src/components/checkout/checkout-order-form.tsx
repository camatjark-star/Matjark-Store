"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useRef, useState, type ReactNode } from "react";
import { createParentOrder } from "@/app/actions";
import { CheckoutAddressSelector } from "@/components/checkout/checkout-address-selector";
import { uploadPaymentReceiptFile } from "@/components/account/payment-receipt-upload";
import { formatPrice, safeRemoteImage } from "@/lib/marketplace";
import type { DeliveryFeeQuote } from "@/lib/delivery-fees";
import { createClient } from "@/lib/supabase/browser";

type Method = {
  id: "cash" | "vodafone_cash" | "instapay";
  label: string;
  description: string;
  account: string;
  account_name: string;
  instructions: string;
  qr_url: string;
  sort_order: number;
};

type Address = {
  id: string;
  label: string;
  line1: string;
  city: string;
  phone: string | null;
  is_default: boolean;
};

type ReceiptTarget = { orderId: string; paymentId: string };
type DeliveryPreview = {
  quotesByAddressId: Record<string, DeliveryFeeQuote>;
  orderSubtotal: number;
  tax: number;
  discount: number;
  mode: "single_per_order" | "per_store";
  chargeDelivery: boolean;
};
type GlobalPaymentPreview = {
  has_global_items: boolean;
  product_amount_egp: number;
  international_shipping_egp: number;
  cod_deposit_percent: number;
  cod_deposit_egp: number;
  cod_due_at_delivery_egp: number;
  prepaid_due_now_egp: number;
};
type FormState =
  | { kind: "idle" }
  | { kind: "error"; message: string }
  | { kind: "receipt_failed"; message: string; orderNumber: string; targets: ReceiptTarget[]; stagePath: string }
  | { kind: "receipt_unavailable"; message: string; orderNumber: string }
  | { kind: "receipt_cleanup_failed"; message: string; orderNumber: string }
  | { kind: "order_unknown"; message: string };

const initialState: FormState = { kind: "idle" };
const transferMethods = new Set(["vodafone_cash", "instapay"]);
const receiptAccept = "image/jpeg,image/png,image/webp";

function getOrderErrorMessage(error: string) {
  const messages: Record<string, string> = {
    address: "اختر عنوان توصيل صالحاً أو أضف عنواناً جديداً.",
    phone: "أدخل رقم هاتف صحيحاً لإتمام الطلب.",
    payment: "اختر وسيلة دفع مفعّلة.",
    local_cod: "الدفع عند الاستلام غير متاح لأن المورد المحلي لم يؤكد دعم التحصيل. اختر وسيلة دفع إلكترونية.",
    global_shipping: "تعذر التحقق من رسوم الشحن الدولي. حدّث الصفحة بعد قليل قبل تأكيد الطلب.",
    receipt: "تعذر التحقق من صورة الإيصال. أعد اختيارها ثم حاول مجدداً.",
    shipping_minimum: "قيمة المنتجات أقل من الحد الأدنى المطلوب لمنطقة التوصيل المحددة.",
    delivery_limit: "اكتمل الحد اليومي للتوصيل. حاول مرة أخرى في يوم آخر.",
    "order-conflict": "تغيّرت بيانات هذا الإرسال بعد بدء الطلب. راجع طلباتك قبل إعادة المحاولة.",
    order: "تعذر إنشاء الطلب. تحقق من المخزون والحد الأدنى ومنطقة التوصيل ثم حاول مجدداً.",
  };
  return messages[error] ?? messages.order;
}

export function CheckoutOrderForm({
  addresses,
  fallbackPhone,
  methods,
  userId,
  checkoutIdempotencyKey,
  summary,
  deliveryPreview,
  globalPaymentPreview,
  globalPolicyUnavailable,
  localCashAllowed,
  localCodMessage,
}: {
  addresses: Address[];
  fallbackPhone: string;
  methods: Method[];
  userId: string;
  checkoutIdempotencyKey: string;
  summary: ReactNode;
  deliveryPreview: DeliveryPreview;
  globalPaymentPreview: GlobalPaymentPreview;
  globalPolicyUnavailable: boolean;
  localCashAllowed: boolean;
  localCodMessage: string | null;
}) {
  const router = useRouter();
  const receiptFile = useRef<File | null>(null);
  const stagePathRef = useRef<string | null>(null);
  const [selectedMethod, setSelectedMethod] = useState<Method["id"] | "global_cod">(localCashAllowed ? methods[0]?.id ?? "cash" : methods.find((method) => method.id !== "cash")?.id ?? "cash");
  const availableDepositMethods = methods.filter((method) => transferMethods.has(method.id));
  const [globalDepositMethod, setGlobalDepositMethod] = useState<"vodafone_cash" | "instapay">(
    availableDepositMethods[0]?.id === "vodafone_cash" ? "vodafone_cash" : "instapay",
  );
  const initialAddress = addresses.find((address) => address.is_default) ?? addresses[0];
  const [selectedAddressId, setSelectedAddressId] = useState(initialAddress?.id ?? "");
  const [stagedReceiptPath, setStagedReceiptPath] = useState("");
  const [stagingReceipt, setStagingReceipt] = useState(false);
  const [localMessage, setLocalMessage] = useState("");
  const submissionGuard = useRef(false);
  const [submissionLocked, setSubmissionLocked] = useState(false);
  const unlockSubmission = () => {
    submissionGuard.current = false;
    setSubmissionLocked(false);
  };

  function discardStagedReceipt() {
    const path = stagePathRef.current;
    stagePathRef.current = null;
    setStagedReceiptPath("");
    if (path) {
      void removeStagedReceipt(path).then((removed) => {
        if (!removed) setLocalMessage("تعذر حذف صورة الإيصال المؤقتة؛ أعد المحاولة أو تواصل مع الدعم.");
      });
    }
  }

  function handleMethodChange(method: Method["id"] | "global_cod") {
    const currentReceiptMethod = selectedMethod === "global_cod" ? globalDepositMethod : selectedMethod;
    const nextReceiptMethod = method === "global_cod" ? globalDepositMethod : method;
    setSelectedMethod(method);
    if (currentReceiptMethod !== nextReceiptMethod && state.kind !== "receipt_failed") discardStagedReceipt();
  }

  function handleReceiptChange(file: File | null) {
    receiptFile.current = file;
    if (state.kind !== "receipt_failed" && stagePathRef.current) discardStagedReceipt();
  }

  async function removeStagedReceipt(path: string) {
    try {
      const { error } = await createClient().storage.from("payment-receipts").remove([path]);
      if (error) {
        console.error("Could not remove staged payment receipt", { message: error.message });
        return false;
      }
      return true;
    } catch (error) {
      console.error("Could not remove staged payment receipt", error);
      return false;
    }
  }

  async function submitReceipt(orderNumber: string, targets: ReceiptTarget[], stagePath: string): Promise<FormState> {
    const receiptFailed = (message: string): FormState => {
      unlockSubmission();
      return { kind: "receipt_failed", message, orderNumber, targets, stagePath };
    };
    let file = receiptFile.current;
    if (!file) {
      try {
        const { data, error } = await createClient().storage.from("payment-receipts").download(stagePath);
        if (error || !data) return receiptFailed("تعذر استعادة صورة الإيصال المؤقتة. اختر الصورة مجدداً للمحاولة.");
        file = new File([data], "receipt", { type: data.type });
      } catch (error) {
        console.error("Could not restore staged payment receipt", error);
        return receiptFailed("تعذر استعادة صورة الإيصال المؤقتة. اختر الصورة مجدداً للمحاولة.");
      }
    }

    for (const target of targets) {
      try {
        const result = await uploadPaymentReceiptFile(file, target.orderId, target.paymentId);
        if (!result.ok) return receiptFailed(result.message);
      } catch (error) {
        console.error("Payment receipt submission failed", error);
        return receiptFailed("تعذر إرسال الإيصال بسبب خطأ مؤقت. أعد المحاولة دون إنشاء طلب جديد.");
      }
    }

    if (!await removeStagedReceipt(stagePath)) {
      return { kind: "receipt_cleanup_failed", message: "تم إرسال الإيصال بنجاح، لكن تعذر حذف النسخة المؤقتة. افتح الطلب لمتابعة الدفع.", orderNumber };
    }
    stagePathRef.current = null;
    setStagedReceiptPath("");
    router.push(`/checkout/success?order=${encodeURIComponent(orderNumber)}`);
    return initialState;
  }

  const [state, formAction, pending] = useActionState(
    async (previousState: FormState, form: FormData): Promise<FormState> => {
      if (previousState.kind === "receipt_failed") {
        return submitReceipt(previousState.orderNumber, previousState.targets, previousState.stagePath);
      }
      if (previousState.kind === "receipt_unavailable" || previousState.kind === "order_unknown") return previousState;

      const method = String(form.get("payment_method") || "cash");
      const depositMethod = String(form.get("global_deposit_payment_method") || "cash");
      const requiresTransfer = method === "global_cod" ? depositMethod !== "cash" : transferMethods.has(method as Method["id"]);
      let stagePath = stagePathRef.current;
      if (requiresTransfer) {
        const file = receiptFile.current;
        if (!stagePath) {
          if (!file) { unlockSubmission(); return { kind: "error", message: "ارفع صورة إيصال التحويل قبل تأكيد الطلب." }; }
          stagePath = `staging/${userId}/${crypto.randomUUID()}.receipt`;
          setStagingReceipt(true);
          setLocalMessage("");
          try {
            const { error } = await createClient().storage.from("payment-receipts").upload(stagePath, file, {
              cacheControl: "300",
              contentType: file.type,
              upsert: false,
            });
            if (error) {
              console.error("Could not stage checkout payment receipt", { message: error.message });
              unlockSubmission(); return { kind: "error", message: "تعذر رفع صورة الإيصال مؤقتاً. تحقق من اتصالك ثم أعد المحاولة." };
            }
            stagePathRef.current = stagePath;
            setStagedReceiptPath(stagePath);
          } catch (error) {
            console.error("Could not stage checkout payment receipt", error);
            unlockSubmission(); return { kind: "error", message: "تعذر رفع صورة الإيصال مؤقتاً. تحقق من اتصالك ثم أعد المحاولة." };
          } finally {
            setStagingReceipt(false);
          }
        }
        form.set("staged_receipt_path", stagePath);
      }

      let result: Awaited<ReturnType<typeof createParentOrder>>;
      try {
        result = await createParentOrder(form);
      } catch (error) {
        console.error("Checkout submission result is unknown", error);
        return { kind: "order_unknown", message: "تعذر تأكيد نتيجة الطلب. راجع طلباتك قبل محاولة إنشاء طلب جديد." };
      }

      if (result.status === "error") { unlockSubmission(); return { kind: "error", message: getOrderErrorMessage(result.error) }; }
      // Refresh the persistent badge from the committed cart state before
      // receipt handling or navigation. A replay can leave newer cart items.
      window.dispatchEvent(new Event("matjark:cart-updated"));
      if (result.paymentMethod === "cash") {
        router.push(`/checkout/success?order=${encodeURIComponent(result.orderNumber)}`);
        return initialState;
      }
      if (result.status === "receipt_setup_error") {
        const cleaned = await removeStagedReceipt(stagePath!);
        if (cleaned) {
          stagePathRef.current = null;
          setStagedReceiptPath("");
        }
        return {
          kind: "receipt_unavailable",
          orderNumber: result.orderNumber,
          message: cleaned
            ? "تم إنشاء الطلب، لكن تعذر تجهيز ربط الإيصال تلقائياً. افتح صفحة الطلب لرفع الإيصال."
            : "تم إنشاء الطلب، لكن تعذر تجهيز ربط الإيصال أو حذف النسخة المؤقتة. افتح صفحة الطلب لرفع الإيصال.",
        };
      }
      return submitReceipt(result.orderNumber, result.receiptTargets, stagePath!);
    },
    initialState,
  );

  const isTransfer = selectedMethod === "global_cod" || transferMethods.has(selectedMethod);
  const isGlobalCod = selectedMethod === "global_cod";
  const isRetryingReceipt = state.kind === "receipt_failed";
  const orderAlreadyCreated = state.kind === "receipt_failed" || state.kind === "receipt_unavailable" || state.kind === "receipt_cleanup_failed" || state.kind === "order_unknown";
  const activeAddress = addresses.find((address) => address.id === selectedAddressId)
    ?? addresses.find((address) => address.is_default)
    ?? addresses[0];
  const activeAddressId = activeAddress?.id ?? selectedAddressId;
  const selectedQuote = deliveryPreview.quotesByAddressId[activeAddressId];
  const deliveryAmount = deliveryPreview.chargeDelivery ? selectedQuote?.fee ?? 0 : 0;
  const internationalShipping = globalPaymentPreview.has_global_items ? Number(globalPaymentPreview.international_shipping_egp || 0) : 0;
  const displayedTotal = globalPolicyUnavailable
    ? null
    : Math.max(0, deliveryPreview.orderSubtotal + deliveryPreview.tax + deliveryAmount + internationalShipping - deliveryPreview.discount);

  return <form action={formAction} onSubmit={(event) => { if (submissionGuard.current) { event.preventDefault(); return; } submissionGuard.current = true; setSubmissionLocked(true); }} className="mt-6 grid gap-5 rounded-2xl border border-[var(--line)] p-5">
    <input type="hidden" name="checkout_idempotency_key" value={checkoutIdempotencyKey} />
    <input type="hidden" name="staged_receipt_path" value={stagedReceiptPath} />
    <input type="hidden" name="global_deposit_payment_method" value={isGlobalCod ? globalDepositMethod : "cash"} />
    <section>
      <h2 className="font-extrabold">عنوان التوصيل</h2>
      <CheckoutAddressSelector key={addresses.map((item) => item.id).join(":")} addresses={addresses} fallbackPhone={fallbackPhone} selectedAddressId={activeAddressId} onAddressChange={setSelectedAddressId} />
    </section>

    <section>
      <h2 className="font-extrabold">وسيلة الدفع</h2>
      {methods.length ? <div className="mt-3 grid gap-2">{methods.map((method) => <label key={method.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] p-3">
        <input required type="radio" name="payment_method" value={method.id} checked={selectedMethod === method.id} disabled={pending || orderAlreadyCreated || globalPolicyUnavailable || (method.id === "cash" && (!localCashAllowed || (globalPaymentPreview.has_global_items && internationalShipping > 0)))} onChange={() => handleMethodChange(method.id)} className="mt-1 accent-[#f7941d]" />
        <span className="min-w-0 flex-1">
          <b>{method.label}</b>
          {method.description ? <span className="mt-1 block text-sm text-[var(--muted)]">{method.description}</span> : null}
          {method.account ? <span dir="ltr" className="mt-2 block text-sm font-bold">{method.account}{method.account_name ? ` · ${method.account_name}` : ""}</span> : null}
          {method.instructions ? <span className="mt-1 block text-xs leading-5 text-[var(--muted)]">{method.instructions}</span> : null}
          {safeRemoteImage(method.qr_url) ? <Image src={safeRemoteImage(method.qr_url)!} alt="رمز التحويل" width={120} height={120} className="mt-2 rounded-lg" /> : null}
        </span>
      </label>)}</div> : <p className="mt-3 text-sm text-red-700">لا توجد وسائل دفع مفعّلة. تواصل مع الإدارة.</p>}
      {localCodMessage ? <p role="status" className="mt-3 rounded-lg bg-orange-50 p-3 text-xs leading-6 text-orange-900">{localCodMessage}</p> : null}
    </section>

    {globalPaymentPreview.has_global_items && internationalShipping > 0 && availableDepositMethods.length ? <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] p-3">
      <input required type="radio" name="payment_method" value="global_cod" checked={isGlobalCod} disabled={pending || orderAlreadyCreated || globalPolicyUnavailable || !localCashAllowed} onChange={() => handleMethodChange("global_cod")} className="mt-1 accent-[#f7941d]" />
      <span className="min-w-0 flex-1">
        <b>الدفع عند الاستلام مع مقدم الشحن الدولي</b>
        <span className="mt-1 block text-sm text-[var(--muted)]">مقدم {globalPaymentPreview.cod_deposit_percent}% من الشحن فقط: {formatPrice(globalPaymentPreview.cod_deposit_egp)}. وعند الاستلام: {formatPrice(globalPaymentPreview.cod_due_at_delivery_egp)}.</span>
        {isGlobalCod ? <select value={globalDepositMethod} onChange={(event) => {
          const method = event.target.value as "vodafone_cash" | "instapay";
          if (method !== globalDepositMethod && state.kind !== "receipt_failed") discardStagedReceipt();
          setGlobalDepositMethod(method);
        }} className="mt-2 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm">
          {availableDepositMethods.map((method) => <option key={method.id} value={method.id}>{method.label}</option>)}
        </select> : null}
      </span>
    </label> : null}

    {isTransfer ? <section className="rounded-xl border border-orange-200 bg-orange-50/70 p-4">
      <h2 className="font-extrabold">إيصال الدفع الإلكتروني</h2>
      <p className="mt-1 text-sm leading-6 text-[var(--muted)]">سيتم رفع صورة إيصال Vodafone Cash أو InstaPay بشكل خاص والتحقق منها قبل إنشاء الطلب. JPG أو PNG أو WebP، بحد أقصى 5 ميجابايت.</p>
      <input type="file" accept={receiptAccept} capture="environment" required aria-label="صورة إيصال الدفع" onChange={(event) => handleReceiptChange(event.currentTarget.files?.[0] ?? null)} disabled={pending || (orderAlreadyCreated && !isRetryingReceipt)} className="mt-3 min-w-0 w-full rounded-xl border border-orange-200 bg-white p-2 text-sm file:me-3 file:rounded-lg file:border-0 file:bg-[var(--surface)] file:px-3 file:py-2" />
      {stagedReceiptPath ? <p className="mt-2 text-sm font-bold text-green-800">تم رفع صورة الإيصال بشكل آمن. يمكنك الآن تأكيد الطلب.</p> : null}
    </section> : <p className="text-sm text-[var(--muted)]">الدفع النقدي لا يتطلب رفع إيصال.</p>}

    <label className="grid gap-1.5 text-sm font-bold">ملاحظات للمتجر (اختياري)<textarea name="notes" rows={3} maxLength={1000} className="rounded-xl border border-[var(--line)] p-3 font-normal" /></label>
    {summary}

    {globalPolicyUnavailable ? <p role="alert" className="rounded-xl bg-orange-50 p-3 text-sm text-orange-900">تعذر تحميل الشحن الدولي وسياسة الدفع. أعد المحاولة لاحقًا.</p> : null}
    {localMessage ? <p role="status" className="rounded-xl bg-orange-50 p-3 text-sm text-orange-900">{localMessage}</p> : null}
    <section aria-live="polite" className="grid gap-2 rounded-xl border border-[var(--line)] p-4 text-sm">
      <h2 className="font-extrabold">إجمالي الطلب التقديري</h2>
      <p className="flex justify-between"><span>التوصيل المحلي</span><b>{formatPrice(deliveryAmount)}</b></p>
      {globalPaymentPreview.has_global_items ? <p className="flex justify-between"><span>الشحن الدولي</span><b>{globalPolicyUnavailable ? "غير متاح" : formatPrice(internationalShipping)}</b></p> : null}
      <p className="text-xs text-[var(--muted)]">{deliveryPreview.mode === "single_per_order" ? "تُحتسب رسوم توصيل واحدة للطلب بالكامل." : "تُحتسب رسوم التوصيل حسب المتاجر المشاركة."}</p>
      {selectedQuote?.etaDaysMin && selectedQuote.etaDaysMax ? <p className="text-xs text-[var(--muted)]">المدة التقديرية: {selectedQuote.etaDaysMin}–{selectedQuote.etaDaysMax} يوم</p> : null}
      {selectedQuote && !selectedQuote.minimumMet ? <p role="alert" className="rounded-lg bg-orange-50 p-2 text-orange-900">الحد الأدنى للتوصيل لهذا العنوان {formatPrice(selectedQuote.minimumOrderAmount ?? 0)}. أضف منتجات أو اختر عنوانًا آخر.</p> : null}
      <p className="flex justify-between border-t border-[var(--line)] pt-2 text-base"><span>الإجمالي التقديري</span><b>{displayedTotal === null ? "غير متاح" : formatPrice(displayedTotal)}</b></p>
    </section>
    {state.kind !== "idle" ? <div role="alert" className="rounded-xl bg-orange-50 p-3 text-sm text-orange-900">
      <p>{state.message}</p>
      {state.kind === "receipt_unavailable" ? <Link href={`/checkout/success?order=${encodeURIComponent(state.orderNumber)}`} className="mt-2 inline-block font-bold underline">فتح الطلب ورفع الإيصال</Link> : null}
      {state.kind === "receipt_cleanup_failed" ? <Link href={`/checkout/success?order=${encodeURIComponent(state.orderNumber)}`} className="mt-2 inline-block font-bold underline">فتح الطلب</Link> : null}
      {state.kind === "order_unknown" ? <Link href="/orders" className="mt-2 inline-block font-bold underline">مراجعة طلباتي</Link> : null}
    </div> : null}

    {addresses.length && methods.length && state.kind !== "receipt_unavailable" && state.kind !== "receipt_cleanup_failed" && state.kind !== "order_unknown" ? <button type="submit" disabled={pending || submissionLocked || globalPolicyUnavailable || Boolean(selectedQuote && !selectedQuote.minimumMet)} className="min-h-12 w-full rounded-xl bg-[var(--brand-orange)] px-5 py-3 font-extrabold text-white disabled:cursor-wait disabled:opacity-60">
      {pending || submissionLocked ? (stagingReceipt ? "جارٍ رفع صورة الإيصال…" : isTransfer ? "جارٍ تأكيد الطلب وإرسال الإيصال…" : "جارٍ تأكيد الطلب…") : isRetryingReceipt ? "إعادة محاولة إرسال الإيصال" : isTransfer ? "رفع الإيصال وإتمام الطلب" : "تأكيد الطلب"}
    </button> : null}
  </form>;
}

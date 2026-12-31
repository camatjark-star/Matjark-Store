import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createAddress } from "@/app/actions";
import { CheckoutOrderForm } from "@/components/checkout/checkout-order-form";
import { createClient } from "@/lib/supabase/server";
import { formatPrice } from "@/lib/marketplace";
import { getEffectiveOptionPrice } from "@/lib/product-price-options";
import { calculateDeliveryFeeQuote, type DeliveryFeeQuote, type DeliveryFeeZone } from "@/lib/delivery-fees";
import { getSupabaseFetchSnapshot, logServerPerformance, monotonicNow, summarizeSupabaseFetches } from "@/lib/performance-diagnostics";
import { createCheckoutOperationKey } from "@/lib/checkout-idempotency";

export const metadata: Metadata = { title: "إتمام الطلب", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Method = { id: "cash" | "vodafone_cash" | "instapay"; label: string; description: string; account: string; account_name: string; instructions: string; qr_url: string; sort_order: number };
type Config = { minimum_order_amount: number; shipping_enabled: boolean; default_delivery_fee: number; free_shipping_enabled: boolean; free_shipping_minimum: number; delivery_fee_mode?: string; shipping_paid_by?: string; eta_days_min?: number; eta_days_max?: number; methods: Method[]; zones: DeliveryFeeZone[] };
type Coupon = { discount_type: string; discount_value: number; min_order_amount: number; max_discount_amount: number | null; category_id: string | null; product_id: string | null };
type CheckoutVariant = { id: string; name: unknown; price_delta: number; is_available: boolean };
type GlobalPaymentPreview = {
  has_global_items: boolean;
  product_amount_egp: number;
  international_shipping_egp: number;
  cod_deposit_percent: number;
  cod_deposit_egp: number;
  cod_due_at_delivery_egp: number;
  prepaid_due_now_egp: number;
};
type LocalPaymentPolicy = { has_local_dropship_items: boolean; cash_allowed: boolean; blocked_provider_names: string[] };
type CheckoutProduct = { id: string; catalog_scope?: "local" | "global"; category_id: string | null; price: number; discount_price: number | null; tax_rate: number; variants?: CheckoutVariant[] };
type CheckoutItem = { id: string; variant_id: string | null; quantity: number; variant: CheckoutVariant | CheckoutVariant[] | null; product: CheckoutProduct | CheckoutProduct[] | null; cart: { id: string; vendor_id: string | null; local_store_id: string | null; coupon_id: string | null; coupon: (Coupon & { id: string }) | ((Coupon & { id: string })[]) | null } | { id: string; vendor_id: string | null; local_store_id: string | null; coupon_id: string | null; coupon: (Coupon & { id: string }) | ((Coupon & { id: string })[]) | null }[] };

function one<T>(value: T | T[] | null) { return Array.isArray(value) ? value[0] : value; }
function currentUnitPrice(item: CheckoutItem, product: CheckoutProduct) {
  const selected = one(item.variant);
  const activeOptions = product.variants?.filter((variant) => variant.is_available) ?? [];
  const selectedOption = product.variants?.find((variant) => variant.id === item.variant_id);
  const variant = selected ?? selectedOption ?? (activeOptions.length === 1 ? activeOptions[0] : undefined);
  return variant
    ? getEffectiveOptionPrice(Number(product.price), product.discount_price === null ? null : Number(product.discount_price), Number(variant.price_delta))
    : Number(product.discount_price && product.discount_price < product.price ? product.discount_price : product.price);
}
function itemRequiresOption(item: CheckoutItem) {
  const product = one(item.product);
  const selected = one(item.variant) ?? product?.variants?.find((variant) => variant.id === item.variant_id);
  const allOptions = product?.variants ?? [];
  const activeOptions = allOptions.filter((variant) => variant.is_available);
  if (activeOptions.length === 0) return false;
  return (activeOptions.length > 1 && !item.variant_id)
    || (item.variant_id !== null && !selected?.is_available);
}
function couponDiscount(subtotal: number, coupon: Coupon | null) {
  if (!coupon || subtotal < Number(coupon.min_order_amount)) return 0;
  let discount = coupon.discount_type === "percentage" ? subtotal * Number(coupon.discount_value) / 100 : Math.min(subtotal, Number(coupon.discount_value));
  if (coupon.max_discount_amount !== null) discount = Math.min(discount, Number(coupon.max_discount_amount));
  return Math.min(subtotal, Math.max(0, discount));
}

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const requestId = crypto.randomUUID();
  const pageStartedAt = monotonicNow();
  const { error: issue } = await searchParams;
  const db = await createClient();
  const authStartedAt = monotonicNow();
  const { data: { user } } = await db.auth.getUser();
  const authenticationMs = Number((monotonicNow() - authStartedAt).toFixed(1));
  if (!user) {
    logServerPerformance("matjark_checkout_page", () => ({
      requestId,
      pathname: "/checkout",
      actionName: "CheckoutPage",
      stageName: "authentication",
      outcome: "unauthenticated",
      authenticationMs,
      profileRetrievalMs: 0,
      ...summarizeSupabaseFetches(getSupabaseFetchSnapshot(db)),
      totalMs: Number((monotonicNow() - pageStartedAt).toFixed(1)),
    }));
    redirect("/login?next=/checkout");
  }
  const queryDurations: Record<string, number> = {};
  const timedQuery = async <T,>(name: string, query: () => Promise<T> | PromiseLike<T>) => {
    const startedAt = monotonicNow();
    try {
      return await query();
    } finally {
      queryDurations[name] = Number((monotonicNow() - startedAt).toFixed(1));
    }
  };
  const dataReadsStartedAt = monotonicNow();
  const [{ data: addresses }, { data: rows }, { data: profile }, configResult, localPaymentPolicyResult] = await Promise.all([
    timedQuery("addresses", () => db.from("addresses").select("id,label,line1,city,phone,is_default").eq("user_id", user.id).order("is_default", { ascending: false })),
    timedQuery("cartItemsWithProductsVariantsAndCoupons", () => db.from("cart_items").select("id,variant_id,quantity,product:products(id,catalog_scope,local_store_id,category_id,price,discount_price,tax_rate,variants:product_variants_public!product_variants_product_id_fkey(id,name,price_delta,is_available)),cart:carts!inner(id,vendor_id,local_store_id,coupon_id,coupon:coupons(id,discount_type,discount_value,min_order_amount,max_discount_amount,category_id,product_id))").eq("cart.user_id", user.id)),
    timedQuery("profilePhone", () => db.from("profiles").select("phone").eq("id", user.id).maybeSingle()),
    timedQuery("checkoutConfigPaymentMethodsAndZones", () => db.rpc("get_public_checkout_details")),
    timedQuery("localSupplierPaymentPolicy", () => db.rpc("local_dropship_get_cart_payment_policy")),
  ]);
  const dataFanoutWallMs = Number((monotonicNow() - dataReadsStartedAt).toFixed(1));
  if (!rows?.length) {
    logServerPerformance("matjark_checkout_page", () => ({
      requestId,
      pathname: "/checkout",
      actionName: "CheckoutPage",
      stageName: "data-validation",
      outcome: "empty-cart",
      authenticationMs,
      queryDurations,
      dataFanoutWallMs,
      ...summarizeSupabaseFetches(getSupabaseFetchSnapshot(db)),
      totalMs: Number((monotonicNow() - pageStartedAt).toFixed(1)),
    }));
    redirect("/cart");
  }
  if (rows.some((row) => !one((row as unknown as CheckoutItem).product) || !one((row as unknown as CheckoutItem).cart))) {
    redirect("/cart?error=unavailable");
  }
  const config = configResult.data as unknown as Config | null;
  const items = rows as unknown as CheckoutItem[];
  const hasGlobalItems = items.some((item) => one(item.product)?.catalog_scope === "global");
  const globalPreviewResult = hasGlobalItems
    ? await timedQuery("globalPaymentPreview", () => db.rpc("get_global_checkout_payment_preview"))
    : { data: null, error: null };
  const globalPaymentPreview = globalPreviewResult.data as GlobalPaymentPreview | null;
  const localPaymentPolicy = localPaymentPolicyResult.data as LocalPaymentPolicy | null;
  const localCashAllowed = !localPaymentPolicyResult.error && localPaymentPolicy?.cash_allowed === true;
  const localCodMessage = localPaymentPolicyResult.error
    ? "تعذر تحميل سياسة الدفع للمورد المحلي. أعد المحاولة قبل تأكيد الطلب."
    : localPaymentPolicy?.has_local_dropship_items && !localCashAllowed
      ? `الدفع عند الاستلام غير متاح لهذا الطلب؛ لم يؤكد المورد دعم التحصيل${localPaymentPolicy.blocked_provider_names?.length ? ` (${localPaymentPolicy.blocked_provider_names.join("، ")})` : ""}. اختر وسيلة دفع إلكترونية.`
      : null;
  const checkoutIdempotencyKey = createCheckoutOperationKey(user.id, items.map((item) => {
    const cart = one(item.cart);
    if (!cart) throw new Error("Checkout cart relationship is missing.");
    return {
      cartId: cart.id,
      cartItemId: item.id,
      variantId: item.variant_id,
      quantity: item.quantity,
      couponId: cart.coupon_id,
    };
  }));
  const validationStartedAt = monotonicNow();
  const itemsNeedOptions = items.some(itemRequiresOption);
  const validationMs = Number((monotonicNow() - validationStartedAt).toFixed(1));
  if (itemsNeedOptions) {
    logServerPerformance("matjark_checkout_page", () => ({
      requestId,
      pathname: "/checkout",
      actionName: "CheckoutPage",
      stageName: "data-validation",
      outcome: "price-option-required",
      authenticationMs,
      queryDurations,
      dataFanoutWallMs,
      validationMs,
      ...summarizeSupabaseFetches(getSupabaseFetchSnapshot(db)),
      totalMs: Number((monotonicNow() - pageStartedAt).toFixed(1)),
    }));
    redirect("/cart?error=price-option");
  }
  const priceCalculationStartedAt = monotonicNow();
  const groups = new Map<string, { subtotal: number; eligibleSubtotal: number; tax: number; coupon: Coupon | null; vendorId: string | null; localStoreId: string | null }>();
  for (const row of items) {
    const product = one(row.product);
    const cart = one(row.cart);
    if (!product || !cart) continue;
    const unit = currentUnitPrice(row, product);
    const coupon = one(cart.coupon);
    const groupKey = product.catalog_scope === "global" ? "global" : `cart:${cart.id}`;
    const group = groups.get(groupKey) ?? { subtotal: 0, eligibleSubtotal: 0, tax: 0, coupon, vendorId: cart.vendor_id, localStoreId: cart.local_store_id };
    group.subtotal += row.quantity * unit;
    if (!coupon || ((!coupon.category_id || product.category_id === coupon.category_id) && (!coupon.product_id || product.id === coupon.product_id))) group.eligibleSubtotal += row.quantity * unit;
    group.tax += row.quantity * unit * Number(product.tax_rate || 0) / 100;
    groups.set(groupKey, group);
  }
  const productSubtotal = [...groups.values()].reduce((sum, group) => sum + group.subtotal, 0);
  const discount = [...groups.values()].reduce((sum, group) => sum + couponDiscount(group.eligibleSubtotal, group.coupon), 0);
  const tax = [...groups.values()].reduce((sum, group) => sum + group.tax, 0);
  const priceCalculationMs = Number((monotonicNow() - priceCalculationStartedAt).toFixed(1));
  const shippingCalculationStartedAt = monotonicNow();
  const zones = config?.zones ?? [];
  const deliverySettings = {
      shipping_enabled: config?.shipping_enabled ?? false,
      default_delivery_fee: config?.default_delivery_fee ?? 0,
      free_shipping_enabled: config?.free_shipping_enabled ?? false,
      free_shipping_minimum: config?.free_shipping_minimum ?? 0,
      delivery_fee_mode: config?.delivery_fee_mode === "per_store" ? "per_store" : "single_per_order",
      shipping_paid_by: config?.shipping_paid_by === "platform" || config?.shipping_paid_by === "merchant" ? config.shipping_paid_by : "customer",
      eta_days_min: config?.eta_days_min ?? 0,
      eta_days_max: config?.eta_days_max ?? 0,
      zones,
  } as const;
  const deliveryGroups = [...groups].filter(([groupKey]) => groupKey !== "global").map(([, group]) => ({ vendorId: group.vendorId, subtotal: group.subtotal }));
  const localSubtotal = deliveryGroups.reduce((sum, group) => sum + group.subtotal, 0);
  const quoteForCity = (city: string | null) => calculateDeliveryFeeQuote({
    settings: deliverySettings,
    city,
    groups: deliveryGroups,
    orderSubtotal: localSubtotal,
  });
  const deliveryQuotesByAddressId = Object.fromEntries((addresses ?? []).map((savedAddress) => [savedAddress.id, deliveryGroups.length ? quoteForCity(savedAddress.city) : { fee: 0, minimumMet: true, minimumOrderAmount: null, etaDaysMin: null, etaDaysMax: null }])) as Record<string, DeliveryFeeQuote>;
  const chargeDelivery = Boolean(deliveryGroups.length && config?.shipping_enabled && config.methods?.length);
  const shippingCalculationMs = Number((monotonicNow() - shippingCalculationStartedAt).toFixed(1));
  const methods = config?.methods ?? [];
  logServerPerformance("matjark_checkout_page", () => {
    const snapshot = getSupabaseFetchSnapshot(db);
    return {
    requestId,
    pathname: "/checkout",
    actionName: "CheckoutPage",
    stageName: "server-component-data-and-calculation",
    outcome: configResult.error ? "loaded-with-config-error" : "loaded",
    errorCategory: configResult.error?.code ? "database_query" : null,
    authenticationMs,
    profileRetrievalMs: queryDurations.profilePhone,
    queryDurations,
    dataFanoutWallMs,
    cartProductVariantCouponData: "embedded_in_cart_items_query",
    priceCalculationMs,
    shippingCalculationMs,
    checkoutValidationMs: validationMs,
    rowCounts: {
      cartItems: items.length,
      addresses: addresses?.length ?? 0,
      groups: groups.size,
      paymentMethods: methods.length,
      deliveryZones: zones.length,
      embeddedPriceOptions: items.reduce((count, item) => count + (one(item.product)?.variants?.length ?? 0), 0),
    },
    renderTiming: "measured by outer Next.js request; Server Component return cannot observe completed React rendering",
    ...summarizeSupabaseFetches(snapshot),
    supabaseRequests: snapshot.requests,
    serverComponentPreReturnMs: Number((monotonicNow() - pageStartedAt).toFixed(1)),
    };
  });
  return <section className="mx-auto max-w-3xl px-4 py-8">
    <h1 className="text-2xl font-black">إتمام الطلب</h1>
    {issue ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm text-orange-900">{issue === "address" ? "اختر عنوان توصيل صالحاً أو أضف عنواناً جديداً." : issue === "phone" ? "أدخل رقم هاتف صحيحاً لإتمام الطلب." : "تعذر إتمام الإجراء. تحقق من بيانات الطلب ثم حاول مجدداً."}</p> : null}
    {configResult.error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm text-orange-900">تعذر تحميل خيارات الدفع والتوصيل؛ لا يمكن تأكيد الطلب حالياً.</p> : null}
    <CheckoutOrderForm
      addresses={addresses ?? []}
      fallbackPhone={profile?.phone || user.phone || ""}
      methods={methods}
      userId={user.id}
      checkoutIdempotencyKey={checkoutIdempotencyKey}
      deliveryPreview={{
        quotesByAddressId: deliveryQuotesByAddressId,
        orderSubtotal: productSubtotal,
        tax,
        discount,
        mode: deliverySettings.delivery_fee_mode,
        chargeDelivery,
      }}
      globalPaymentPreview={globalPaymentPreview ?? {
        has_global_items: items.some((item) => one(item.product)?.catalog_scope === "global"),
        product_amount_egp: 0,
        international_shipping_egp: 0,
        cod_deposit_percent: 50,
        cod_deposit_egp: 0,
        cod_due_at_delivery_egp: 0,
        prepaid_due_now_egp: 0,
      }}
      globalPolicyUnavailable={Boolean(globalPreviewResult.error && items.some((item) => one(item.product)?.catalog_scope === "global"))}
      localCashAllowed={localCashAllowed}
      localCodMessage={localCodMessage}
      summary={<section className="grid gap-2 rounded-xl bg-[var(--surface)] p-4 text-sm"><h2 className="font-extrabold">ملخص الفاتورة التقديري</h2><p className="flex justify-between"><span>المنتجات</span><b>{formatPrice(productSubtotal)}</b></p><p className="flex justify-between"><span>الضريبة</span><b>{formatPrice(tax)}</b></p><p className="flex justify-between"><span>الخصم</span><b>−{formatPrice(discount)}</b></p></section>}
    />
    <details className="mt-4 rounded-2xl border border-[var(--line)] p-5"><summary className="cursor-pointer font-extrabold">إضافة عنوان جديد</summary><form action={createAddress} className="mt-4 grid gap-3 sm:grid-cols-2"><input type="hidden" name="return_to" value="/checkout"/><input name="label" defaultValue="المنزل" required aria-label="اسم العنوان" className="rounded-xl border border-[var(--line)] px-3 py-3" /><input name="city" required placeholder="المحافظة أو المدينة" aria-label="المحافظة أو المدينة" className="rounded-xl border border-[var(--line)] px-3 py-3" /><input name="line1" required placeholder="العنوان بالتفصيل" aria-label="العنوان بالتفصيل" className="rounded-xl border border-[var(--line)] px-3 py-3 sm:col-span-2" /><input name="line2" placeholder="علامة مميزة (اختياري)" aria-label="علامة مميزة" className="rounded-xl border border-[var(--line)] px-3 py-3 sm:col-span-2" /><input name="phone" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" defaultValue={profile?.phone || user.phone || ""} placeholder="رقم الهاتف للتواصل على هذا العنوان" aria-label="رقم الهاتف للتواصل على هذا العنوان" required minLength={7} maxLength={24} className="rounded-xl border border-[var(--line)] px-3 py-3 text-left sm:col-span-2" /><button className="rounded-xl border border-[var(--line)] px-4 py-3 text-sm font-bold sm:col-span-2">حفظ العنوان</button></form></details>
    <Link href="/cart" className="mt-5 inline-block text-sm font-bold text-[var(--brand-orange)]">العودة إلى السلة</Link>
  </section>;
}

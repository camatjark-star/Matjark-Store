import Link from "next/link";
import Image from "next/image";
import { WatermarkOverlay } from "@/components/media/watermark-overlay";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { applyCouponToCart, removeCouponFromCart } from "@/app/actions";
import { formatPrice, localized, productImage, type Localized } from "@/lib/marketplace";
import { getEffectiveOptionPrice } from "@/lib/product-price-options";
import { getSupabaseFetchSnapshot, logServerPerformance, monotonicNow, summarizeSupabaseFetches } from "@/lib/performance-diagnostics";
import { CouponSubmitButton } from "@/components/cart/coupon-submit-button";
import { CartItemActionForm } from "@/components/cart/cart-item-action-form";
import { isCatalogProductAvailable } from "@/lib/inventory";
import type { InventoryMode } from "@/lib/inventory";
export const metadata: Metadata = { title: "سلة التسوق", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
type Coupon = { id: string; code: string; discount_type: string; discount_value: number; min_order_amount: number; max_discount_amount: number | null; starts_at: string; ends_at: string | null; category_id: string | null; product_id: string | null };
type Cart = { id: string; vendor_id: string | null; local_store_id: string | null; coupon_id: string | null; vendor: { business_name: string; inventory_mode: string } | { business_name: string; inventory_mode: string }[] | null; local_store: { name: Localized; status: string } | { name: Localized; status: string }[] | null; coupon: Coupon | Coupon[] | null };
type CartVariant = { id: string; name: Localized; price_delta: number; is_available: boolean };
type CartItem = { id: string; cart_id: string; variant_id: string | null; unit_price: number; quantity: number; variant: CartVariant | CartVariant[] | null; product: { id: string; slug: string | null; category_id: string | null; catalog_scope?: "local" | "global"; name: Localized; images: unknown; price: number; discount_price: number | null; in_stock: boolean; is_available: boolean; global_eta_days_min?: number | null; global_eta_days_max?: number | null; variants?: CartVariant[] } | null; cart: Cart | Cart[] };
function cartOf(value: Cart | Cart[]) { return Array.isArray(value) ? value[0] : value; }
function couponOf(value: Coupon | Coupon[] | null) { return Array.isArray(value) ? value[0] : value; }
function variantOf(value: CartVariant | CartVariant[] | null) { return Array.isArray(value) ? value[0] : value; }
function currentUnitPrice(item: CartItem) {
  const product = item.product;
  const activeOptions = product?.variants?.filter((option) => option.is_available) ?? [];
  const selectedVariant = product?.variants?.find((option) => option.id === item.variant_id);
  const variant = variantOf(item.variant) ?? selectedVariant ?? (activeOptions.length === 1 ? activeOptions[0] : undefined);
  if (!product) return 0;
  return variant
    ? getEffectiveOptionPrice(Number(product.price), product.discount_price === null ? null : Number(product.discount_price), Number(variant.price_delta))
    : Number(product.discount_price && product.discount_price < product.price ? product.discount_price : product.price);
}
function itemNeedsPriceOption(item: CartItem) {
  const allOptions = item.product?.variants ?? [];
  const activeOptions = allOptions.filter((variant) => variant.is_available);
  const selectedVariant = variantOf(item.variant) ?? allOptions.find((variant) => variant.id === item.variant_id);
  if (activeOptions.length === 0) return false;
  return (activeOptions.length > 1 && !item.variant_id)
    || (item.variant_id !== null && !selectedVariant?.is_available);
}

export default async function CartPage({ searchParams }: { searchParams: Promise<{ coupon?: string; error?: string; removed?: string }> }) {
  const requestId = crypto.randomUUID();
  const pageStartedAt = monotonicNow();
  const params = await searchParams; const db = await createClient();
  const authStartedAt = monotonicNow();
  const { data: { user }, error: authError } = await db.auth.getUser();
  const authenticationMs = Number((monotonicNow() - authStartedAt).toFixed(1));
  if (!user) {
    logServerPerformance("matjark_cart_page", () => ({
      requestId,
      pathname: "/cart",
      actionName: "CartPage",
      stageName: "authentication",
      outcome: "unauthenticated",
      authenticationMs,
      profileRetrievalMs: 0,
      errorCategory: authError?.name ?? null,
      ...summarizeSupabaseFetches(getSupabaseFetchSnapshot(db)),
      totalMs: Number((monotonicNow() - pageStartedAt).toFixed(1)),
    }));
    redirect("/login?next=/cart");
  }
  const cartQueryStartedAt = monotonicNow();
  const { data, error } = await db.from("cart_items").select("id,cart_id,variant_id,unit_price,quantity,product:products(id,slug,category_id,catalog_scope,name,images,price,discount_price,in_stock,is_available,global_eta_days_min,global_eta_days_max,variants:product_variants_public!product_variants_product_id_fkey(id,name,price_delta,is_available)),cart:carts!inner(id,vendor_id,local_store_id,coupon_id,vendor:vendors(business_name,inventory_mode),local_store:local_category_stores!carts_local_store_id_fkey(name,status),coupon:coupons(id,code,discount_type,discount_value,min_order_amount,max_discount_amount,starts_at,ends_at,category_id,product_id))").eq("cart.user_id", user.id).order("id");
  const cartQueryMs = Number((monotonicNow() - cartQueryStartedAt).toFixed(1));
  const items = (data ?? []) as unknown as CartItem[];
  const priceCalculationStartedAt = monotonicNow();
  const unitPriceByItem = new Map(items.map((item) => [item.id, currentUnitPrice(item)]));
  const needsOptionByItem = new Map(items.map((item) => [item.id, itemNeedsPriceOption(item)]));
  const groups = new Map<string, { cart: Cart; items: CartItem[] }>();
  for (const item of items) { const cart = cartOf(item.cart); const group = groups.get(cart.id) ?? { cart, items: [] }; group.items.push(item); groups.set(cart.id, group); }
  let total = 0;
  for (const { cart, items: rows } of groups.values()) {
    const coupon = couponOf(cart.coupon); let subtotal = 0; let discount = 0;
    const eligibleSubtotal = coupon ? rows.reduce((sum, item) => {
      const product = item.product;
      if (!product || (coupon.category_id && product.category_id !== coupon.category_id) || (coupon.product_id && product.id !== coupon.product_id)) return sum;
      return sum + item.quantity * (unitPriceByItem.get(item.id) ?? 0);
    }, 0) : 0;
    for (const item of rows) subtotal += item.quantity * (unitPriceByItem.get(item.id) ?? 0);
    const eligibleAmount = coupon ? eligibleSubtotal : subtotal;
    if (coupon && eligibleAmount >= Number(coupon.min_order_amount)) {
      discount = coupon.discount_type === "percentage" ? eligibleAmount * Number(coupon.discount_value) / 100 : Math.min(eligibleAmount, Number(coupon.discount_value));
      if (coupon.max_discount_amount !== null) discount = Math.min(discount, Number(coupon.max_discount_amount));
    }
    total += Math.max(0, subtotal - discount);
  }
  const priceCalculationMs = Number((monotonicNow() - priceCalculationStartedAt).toFixed(1));
  const couponMessages: Record<string, string> = { applied: "تم تطبيق الكوبون على متجره.", removed: "تمت إزالة الكوبون.", invalid: "الكوبون غير صالح لهذا المتجر أو انتهت صلاحيته.", limit: "وصلت إلى حد استخدام هذا الكوبون." };
  const validationStartedAt = monotonicNow();
  const itemsNeedOptions = items.some((item) => needsOptionByItem.get(item.id));
  const validationMs = Number((monotonicNow() - validationStartedAt).toFixed(1));
  logServerPerformance("matjark_cart_page", () => {
    const snapshot = getSupabaseFetchSnapshot(db);
    return {
    requestId,
    pathname: "/cart",
    actionName: "CartPage",
    stageName: "server-component-data-and-calculation",
    outcome: error ? "cart-query-error" : "loaded",
    errorCategory: error?.code ? "database_query" : null,
    authenticationMs,
    profileRetrievalMs: 0,
    cartQueryMs,
    productRetrieval: "embedded_in_cart_query",
    storeRetrieval: "embedded_in_cart_query",
    priceOptionsRetrieval: "embedded_in_cart_query",
    couponRetrieval: "embedded_in_cart_query",
    priceCalculationMs,
    validationMs,
    shippingCalculationMs: null,
    rowCounts: {
      cartItems: items.length,
      products: items.filter((item) => item.product).length,
      priceOptionRows: items.reduce((count, item) => count + (item.product?.variants?.length ?? 0), 0),
      stores: groups.size,
      cartsWithCoupon: [...groups.values()].filter(({ cart }) => Boolean(couponOf(cart.coupon))).length,
    },
    renderTiming: "measured by outer Next.js request; Server Component return cannot observe completed React rendering",
    ...summarizeSupabaseFetches(snapshot),
    supabaseRequests: snapshot.requests,
    serverComponentPreReturnMs: Number((monotonicNow() - pageStartedAt).toFixed(1)),
    };
  });
  return (
    <section className="mx-auto max-w-4xl px-3 py-6 sm:px-4 sm:py-8">
      <h1 className="text-2xl font-black">سلة التسوق</h1>
      {params.error === "stock" ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">الكمية المطلوبة تتجاوز المتاح حالياً لهذا المنتج.</p> : params.error === "price-option" ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">اختر خيار السعر المطلوب من صفحة المنتج قبل إتمام الطلب.</p> : params.error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">تعذر تحديث السلة. تحقق من المنتج وحاول مجدداً.</p> : null}
      {params.removed === "1" ? <p role="status" className="mt-4 rounded-xl bg-[#eef5df] p-3 text-sm">تم حذف المنتج من السلة.</p> : null}
      {params.coupon && couponMessages[params.coupon] ? <p role="status" className={`mt-4 rounded-xl p-3 text-sm ${params.coupon === "applied" || params.coupon === "removed" ? "bg-[#eef5df]" : "bg-orange-50 text-orange-900"}`}>{couponMessages[params.coupon]}</p> : null}
      {error ? <p role="status" className="mt-5 rounded-xl bg-[var(--surface)] p-4 text-sm">تعذر تحميل السلة. حاول مجدداً.</p> : groups.size ? (
        <div className="mt-6 grid gap-5">
          {[...groups.values()].map(({ cart, items: rows }) => {
            const vendor = Array.isArray(cart.vendor) ? cart.vendor[0] : cart.vendor;
            const localStore = Array.isArray(cart.local_store) ? cart.local_store[0] : cart.local_store;
            const coupon = couponOf(cart.coupon);
            return <section key={cart.id} className="grid min-w-0 gap-3 rounded-2xl border border-[var(--line)] p-3 sm:p-4">
              <h2 className="text-lg font-black">{cart.vendor_id ? vendor?.business_name || "متجر" : cart.local_store_id ? localized(localStore?.name ?? null) || "منتجات محلية" : "منتجات عالمية · شحن دولي"}</h2>
              {rows.map((item) => {
                const product = item.product;
                if (!product) return <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--surface)] p-3"><p className="text-sm font-bold text-red-700">هذا المنتج لم يعد متاحاً. احذفه من السلة للمتابعة.</p><CartItemActionForm itemId={item.id} quantity={0} itemName="منتج غير متاح"/></article>;
                const activeOptions = product.variants?.filter((option) => option.is_available) ?? [];
                const variant = variantOf(item.variant) ?? product.variants?.find((option) => option.id === item.variant_id) ?? (activeOptions.length === 1 ? activeOptions[0] : undefined);
                const image = productImage(product.images);
                const price = unitPriceByItem.get(item.id) ?? 0;
                const stockUnavailable = !isCatalogProductAvailable({
                  catalogScope: product.catalog_scope === "global" ? "global" : "local",
                  inventoryMode: (vendor?.inventory_mode ?? "tracked") as InventoryMode,
                  isAvailable: product.is_available,
                  inStock: product.in_stock,
                  variants: product.variants,
                });
                const optionUnavailable = item.variant_id !== null && !variant?.is_available;
                const needsOption = needsOptionByItem.get(item.id) ?? false;
                const productName = localized(product.name);
                const productHref = product.catalog_scope === "global" ? `/global-products/${encodeURIComponent(product.slug || product.id)}` : `/products/${encodeURIComponent(product.slug || product.id)}`;
                return <article key={item.id} className="grid min-w-0 grid-cols-[4rem_minmax(0,1fr)_2.75rem] items-start gap-3 rounded-xl bg-[var(--surface)] p-3 sm:grid-cols-[5rem_minmax(0,1fr)_2.75rem] sm:gap-5">
                  <Link href={productHref} aria-label={`عرض ${productName}`} className="shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-orange)]">
                    {image ? <span className="relative block"><Image src={image} alt="" width={88} height={88} className="h-16 w-16 rounded-xl object-cover sm:h-20 sm:w-20"/><WatermarkOverlay seed={`product-${product.id}-0`} compact/></span> : <span aria-hidden="true" className="block h-16 w-16 rounded-xl bg-white sm:h-20 sm:w-20"/>}
                  </Link>
                  <div className="min-w-0">
                    <Link href={productHref} className="line-clamp-2 break-words text-sm font-bold">{productName}</Link>
                    {variant ? <p className="mt-1 break-words text-xs font-bold text-[var(--muted)]">الخيار: {localized(variant.name)}</p> : null}
                    <p className="mt-1 text-sm font-extrabold">{formatPrice(price)}</p>
                    <CartItemActionForm itemId={item.id} quantity={item.quantity} itemName={productName}/>
                    {needsOption ? <p className="mt-1 text-xs text-red-700"><Link href={productHref} className="font-bold underline">اختر خيار السعر من صفحة المنتج</Link>.</p> : null}
                    {product.catalog_scope === "global" ? <p className="mt-1 text-xs text-[var(--muted)]">المدة الدولية المتوقعة: {product.global_eta_days_min != null && product.global_eta_days_max != null ? `${product.global_eta_days_min}–${product.global_eta_days_max} يومًا` : "تُحدد عند تأكيد المورد"} · لا يُسند هذا المسار إلى سائق محلي.</p> : null}
                    {!product.is_available || stockUnavailable || optionUnavailable ? <p className="mt-1 text-xs text-red-600">راجع توفر المنتج أو الخيار قبل إتمام الطلب.</p> : null}
                  </div>
                  <CartItemActionForm itemId={item.id} quantity={0} itemName={productName}/>
                </article>;
              })}
              {cart.vendor_id !== null ? <div className="grid gap-2 rounded-xl border border-dashed border-[var(--line)] p-3">
                <form action={applyCouponToCart} className="flex flex-wrap gap-2">
                  <input type="hidden" name="vendor_id" value={cart.vendor_id}/>
                  <label className="sr-only" htmlFor={`coupon-${cart.id}`}>كود خصم هذا المتجر</label>
                  <input id={`coupon-${cart.id}`} name="coupon_code" autoCapitalize="characters" autoComplete="off" maxLength={40} defaultValue={coupon?.code || ""} placeholder="كود الخصم" className="min-w-0 min-h-11 flex-1 rounded-lg border border-[var(--line)] px-3 text-sm"/>
                  <CouponSubmitButton/>
                </form>
                {coupon ? <form action={removeCouponFromCart}><input type="hidden" name="vendor_id" value={cart.vendor_id}/><button type="submit" className="min-h-10 px-1 text-right text-xs font-bold text-red-700">إزالة {coupon.code}</button></form> : null}
              </div> : cart.local_store_id ? <p className="rounded-xl bg-[#eef5df] p-3 text-xs leading-5">تُحسب منتجات المنصة المحلية في سلتها الموحدة، وتُراجع أسعارها وتوفرها عند إتمام الطلب.</p> : <p className="rounded-xl bg-[#eef5df] p-3 text-xs leading-5">لا تُطبّق كوبونات المتاجر المحلية على المنتجات العالمية.</p>}
            </section>;
          })}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--surface)] p-4"><span className="font-bold">الإجمالي التقديري بعد الخصم</span><strong>{formatPrice(total)}</strong></div>
          {itemsNeedOptions ? <p role="alert" className="rounded-xl bg-orange-50 p-3 text-sm text-orange-900">أكمل اختيار السعر للمنتج المشار إليه قبل المتابعة.</p> : <Link href="/checkout" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--brand-orange)] px-5 py-3 text-center font-extrabold text-white">متابعة إتمام الطلب</Link>}
        </div>
      ) : <div className="mt-6 rounded-2xl border border-dashed border-[var(--line)] p-8 text-center sm:p-10"><p className="font-bold">سلتك فارغة حالياً</p><Link href="/products" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-[var(--brand-orange)] px-5 py-3 text-sm font-bold text-white">تصفح المنتجات</Link></div>}
    </section>
  );
}

import Link from "next/link";
import Image from "next/image";
import { WatermarkOverlay } from "@/components/media/watermark-overlay";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { applyCouponToCart, removeCouponFromCart, updateCartItem } from "@/app/actions";
import { formatPrice, localized, productImage, type Localized } from "@/lib/marketplace";
import { getEffectiveOptionPrice } from "@/lib/product-price-options";
export const metadata: Metadata = { title: "سلة التسوق", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
type Coupon = { id: string; code: string; discount_type: string; discount_value: number; min_order_amount: number; max_discount_amount: number | null; starts_at: string; ends_at: string | null; category_id: string | null; product_id: string | null };
type Cart = { id: string; vendor_id: string; coupon_id: string | null; vendor: { business_name: string; inventory_mode: string } | { business_name: string; inventory_mode: string }[] | null; coupon: Coupon | Coupon[] | null };
type CartVariant = { id: string; name: Localized; price_delta: number; is_available: boolean };
type CartItem = { id: string; cart_id: string; variant_id: string | null; unit_price: number; quantity: number; variant: CartVariant | CartVariant[] | null; product: { id: string; slug: string | null; category_id: string | null; name: Localized; images: unknown; price: number; discount_price: number | null; in_stock: boolean; is_available: boolean; variants?: CartVariant[] } | null; cart: Cart | Cart[] };
function cartOf(value: Cart | Cart[]) { return Array.isArray(value) ? value[0] : value; }
function couponOf(value: Coupon | Coupon[] | null) { return Array.isArray(value) ? value[0] : value; }
function variantOf(value: CartVariant | CartVariant[] | null) { return Array.isArray(value) ? value[0] : value; }
function currentUnitPrice(item: CartItem) {
  const product = item.product;
  const activeOptions = product?.variants?.filter((option) => option.is_available) ?? [];
  const variant = variantOf(item.variant) ?? (activeOptions.length === 1 ? activeOptions[0] : undefined);
  if (!product) return 0;
  return variant
    ? getEffectiveOptionPrice(Number(product.price), product.discount_price === null ? null : Number(product.discount_price), Number(variant.price_delta))
    : Number(product.discount_price && product.discount_price < product.price ? product.discount_price : product.price);
}
function itemNeedsPriceOption(item: CartItem) {
  const allOptions = item.product?.variants ?? [];
  const activeOptions = allOptions.filter((variant) => variant.is_available);
  const selectedVariant = variantOf(item.variant);
  return allOptions.length > 0 && (
    activeOptions.length === 0
    || (activeOptions.length > 1 && !item.variant_id)
    || (item.variant_id !== null && !selectedVariant?.is_available)
  );
}

export default async function CartPage({ searchParams }: { searchParams: Promise<{ coupon?: string; error?: string }> }) {
  const params = await searchParams; const db = await createClient(); const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login?next=/cart");
  const { data, error } = await db.from("cart_items").select("id,cart_id,variant_id,unit_price,quantity,variant:product_variants!cart_items_variant_id_fkey(id,name,price_delta,is_available),product:products(id,slug,category_id,name,images,price,discount_price,in_stock,is_available,variants:product_variants!product_variants_product_id_fkey(id,name,price_delta,is_available)),cart:carts!inner(id,vendor_id,coupon_id,vendor:vendors(business_name,inventory_mode),coupon:coupons(id,code,discount_type,discount_value,min_order_amount,max_discount_amount,starts_at,ends_at,category_id,product_id))").eq("cart.user_id", user.id).order("id");
  const items = (data ?? []) as unknown as CartItem[];
  const groups = new Map<string, { cart: Cart; items: CartItem[] }>();
  for (const item of items) { const cart = cartOf(item.cart); const group = groups.get(cart.id) ?? { cart, items: [] }; group.items.push(item); groups.set(cart.id, group); }
  const subtotalFor = (rows: CartItem[]) => rows.reduce((sum, item) => sum + item.quantity * currentUnitPrice(item), 0);
  let total = 0;
  for (const { cart, items: rows } of groups.values()) {
    const subtotal = subtotalFor(rows); const coupon = couponOf(cart.coupon); let discount = 0;
    const eligibleSubtotal = coupon ? rows.reduce((sum, item) => {
      const product = item.product;
      if (!product || (coupon.category_id && product.category_id !== coupon.category_id) || (coupon.product_id && product.id !== coupon.product_id)) return sum;
      return sum + item.quantity * currentUnitPrice(item);
    }, 0) : subtotal;
    if (coupon && eligibleSubtotal >= Number(coupon.min_order_amount)) {
      discount = coupon.discount_type === "percentage" ? eligibleSubtotal * Number(coupon.discount_value) / 100 : Math.min(eligibleSubtotal, Number(coupon.discount_value));
      if (coupon.max_discount_amount !== null) discount = Math.min(discount, Number(coupon.max_discount_amount));
    }
    total += Math.max(0, subtotal - discount);
  }
  const couponMessages: Record<string, string> = { applied: "تم تطبيق الكوبون على متجره.", removed: "تمت إزالة الكوبون.", invalid: "الكوبون غير صالح لهذا المتجر أو انتهت صلاحيته.", limit: "وصلت إلى حد استخدام هذا الكوبون." };
  const itemsNeedOptions = items.some(itemNeedsPriceOption);
  return <section className="mx-auto max-w-4xl px-4 py-8"><h1 className="text-2xl font-black">سلة التسوق</h1>{params.error === "stock" ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">الكمية المطلوبة تتجاوز المتاح حالياً لهذا المنتج.</p> : params.error === "price-option" ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">اختر خيار السعر المطلوب من صفحة المنتج قبل إتمام الطلب.</p> : params.error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">تعذر تحديث السلة. تحقق من المنتج وحاول مجدداً.</p> : null}{params.coupon && couponMessages[params.coupon] ? <p role="status" className={`mt-4 rounded-xl p-3 text-sm ${params.coupon === "applied" || params.coupon === "removed" ? "bg-[#eef5df]" : "bg-orange-50 text-orange-900"}`}>{couponMessages[params.coupon]}</p> : null}{error ? <p role="status" className="mt-5 rounded-xl bg-[var(--surface)] p-4 text-sm">تعذر تحميل السلة. حاول مجدداً.</p> : groups.size ? <div className="mt-6 grid gap-5">{[...groups.values()].map(({ cart, items: rows }) => { const vendor = Array.isArray(cart.vendor) ? cart.vendor[0] : cart.vendor; const coupon = couponOf(cart.coupon); return <section key={cart.id} className="grid gap-3 rounded-2xl border border-[var(--line)] p-3 sm:p-4"><h2 className="text-lg font-black">{vendor?.business_name || "متجر"}</h2>{rows.map((item) => { const p = item.product; if (!p) return null; const activeOptions = p.variants?.filter((option) => option.is_available) ?? []; const variant = variantOf(item.variant) ?? (activeOptions.length === 1 ? activeOptions[0] : undefined); const image = productImage(p.images); const price = currentUnitPrice(item); const stockUnavailable = vendor?.inventory_mode === "tracked" && !p.in_stock; const optionUnavailable = item.variant_id !== null && !variant?.is_available; const needsOption = itemNeedsPriceOption(item); return <article key={item.id} className="flex gap-3 rounded-xl bg-[var(--surface)] p-3 sm:gap-5"><Link href={`/products/${encodeURIComponent(p.slug || p.id)}`} className="shrink-0">{image ? <span className="relative block"><Image src={image} alt="" width={88} height={88} className="h-20 w-20 rounded-xl object-cover"/><WatermarkOverlay seed={`product-${p.id}-0`} compact/></span> : <div className="h-20 w-20 rounded-xl bg-white"/>}</Link><div className="min-w-0 flex-1"><Link href={`/products/${encodeURIComponent(p.slug || p.id)}`} className="line-clamp-2 text-sm font-bold">{localized(p.name)}</Link>{variant ? <p className="mt-1 text-xs font-bold text-[var(--muted)]">الخيار: {localized(variant.name)}</p> : null}<p className="mt-1 text-sm font-extrabold">{formatPrice(price)}</p><form action={updateCartItem} className="mt-2 flex flex-wrap items-center gap-2"><input type="hidden" name="item_id" value={item.id}/><label className="sr-only" htmlFor={`qty-${item.id}`}>الكمية</label><input id={`qty-${item.id}`} type="number" name="quantity" min="0" max="99" defaultValue={item.quantity} className="w-16 rounded-lg border border-[var(--line)] bg-white px-2 py-1 text-sm"/><button className="text-xs font-bold text-[var(--brand-orange)]">تحديث</button><span className="text-xs text-[var(--muted)]">الكمية صفر تحذف المنتج</span></form>{needsOption ? <p className="mt-1 text-xs text-red-700"><Link href={`/products/${encodeURIComponent(p.slug || p.id)}`} className="font-bold underline">اختر خيار السعر من صفحة المنتج</Link>.</p> : null}{!p.is_available || stockUnavailable || optionUnavailable ? <p className="mt-1 text-xs text-red-600">راجع توفر المنتج أو الخيار قبل إتمام الطلب.</p> : null}</div></article>; })}
      <div className="grid gap-2 rounded-xl border border-dashed border-[var(--line)] p-3"><form action={applyCouponToCart} className="flex flex-wrap gap-2"><input type="hidden" name="vendor_id" value={cart.vendor_id}/><label className="sr-only" htmlFor={`coupon-${cart.id}`}>كود خصم هذا المتجر</label><input id={`coupon-${cart.id}`} name="coupon_code" autoCapitalize="characters" autoComplete="off" maxLength={40} defaultValue={coupon?.code || ""} placeholder="كود الخصم" className="min-w-0 flex-1 rounded-lg border border-[var(--line)] px-3 py-2 text-sm"/><button className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-bold">تطبيق الكوبون</button></form>{coupon ? <form action={removeCouponFromCart}><input type="hidden" name="vendor_id" value={cart.vendor_id}/><button className="text-xs font-bold text-red-700">إزالة {coupon.code}</button></form> : null}</div>
    </section>; })}<div className="flex items-center justify-between rounded-2xl bg-[var(--surface)] p-4"><span className="font-bold">الإجمالي التقديري بعد الخصم</span><strong>{formatPrice(total)}</strong></div>{itemsNeedOptions ? <p role="alert" className="rounded-xl bg-orange-50 p-3 text-sm text-orange-900">أكمل اختيار السعر للمنتج المشار إليه قبل المتابعة.</p> : <Link href="/checkout" className="rounded-xl bg-[var(--brand-orange)] px-5 py-3 text-center font-extrabold text-white">متابعة إتمام الطلب</Link>}</div> : <div className="mt-6 rounded-2xl border border-dashed border-[var(--line)] p-10 text-center"><p className="font-bold">سلتك فارغة حالياً</p><Link href="/products" className="mt-4 inline-flex rounded-xl bg-[var(--brand-orange)] px-5 py-3 text-sm font-bold text-white">تصفح المنتجات</Link></div>}</section>;
}

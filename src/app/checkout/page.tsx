import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createAddress, createParentOrder } from "@/app/actions";
import { createClient } from "@/lib/supabase/server";
import { formatPrice, safeRemoteImage } from "@/lib/marketplace";

export const metadata: Metadata = { title: "إتمام الطلب", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Method = { id: "cash" | "vodafone_cash" | "instapay"; label: string; description: string; account: string; account_name: string; instructions: string; qr_url: string; sort_order: number };
type Zone = { name: string; vendor_id: string | null; fee: number; min_order_amount: number; free_shipping_minimum: number | null; eta_days_min: number | null; eta_days_max: number | null };
type Config = { minimum_order_amount: number; shipping_enabled: boolean; default_delivery_fee: number; free_shipping_enabled: boolean; free_shipping_minimum: number; methods: Method[]; zones: Zone[] };
type Coupon = { discount_type: string; discount_value: number; min_order_amount: number; max_discount_amount: number | null; category_id: string | null; product_id: string | null };
type CheckoutProduct = { id: string; category_id: string | null; price: number; discount_price: number | null; tax_rate: number };
type CheckoutItem = { quantity: number; product: CheckoutProduct | CheckoutProduct[] | null; cart: { vendor_id: string; coupon: Coupon | Coupon[] | null } | { vendor_id: string; coupon: Coupon | Coupon[] | null }[] };

function one<T>(value: T | T[] | null) { return Array.isArray(value) ? value[0] : value; }
function couponDiscount(subtotal: number, coupon: Coupon | null) {
  if (!coupon || subtotal < Number(coupon.min_order_amount)) return 0;
  let discount = coupon.discount_type === "percentage" ? subtotal * Number(coupon.discount_value) / 100 : Math.min(subtotal, Number(coupon.discount_value));
  if (coupon.max_discount_amount !== null) discount = Math.min(discount, Number(coupon.max_discount_amount));
  return Math.min(subtotal, Math.max(0, discount));
}

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error: issue } = await searchParams;
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login?next=/checkout");
  const [{ data: addresses }, { data: rows }, { data: profile }, configResult] = await Promise.all([
    db.from("addresses").select("id,label,line1,city,is_default").eq("user_id", user.id).order("is_default", { ascending: false }),
    db.from("cart_items").select("quantity,product:products(id,category_id,price,discount_price,tax_rate),cart:carts!inner(vendor_id,coupon:coupons(discount_type,discount_value,min_order_amount,max_discount_amount,category_id,product_id))").eq("cart.user_id", user.id),
    db.from("profiles").select("phone").eq("id", user.id).maybeSingle(),
    db.rpc("get_public_checkout_details"),
  ]);
  if (!rows?.length) redirect("/cart");
  const config = configResult.data as unknown as Config | null;
  const items = rows as unknown as CheckoutItem[];
  const groups = new Map<string, { subtotal: number; eligibleSubtotal: number; tax: number; coupon: Coupon | null }>();
  for (const row of items) {
    const product = one(row.product);
    const cart = one(row.cart);
    if (!product || !cart) continue;
    const unit = Number(product.discount_price && product.discount_price < product.price ? product.discount_price : product.price);
    const coupon = one(cart.coupon);
    const group = groups.get(cart.vendor_id) ?? { subtotal: 0, eligibleSubtotal: 0, tax: 0, coupon };
    group.subtotal += row.quantity * unit;
    if (!coupon || ((!coupon.category_id || product.category_id === coupon.category_id) && (!coupon.product_id || product.id === coupon.product_id))) group.eligibleSubtotal += row.quantity * unit;
    group.tax += row.quantity * unit * Number(product.tax_rate || 0) / 100;
    groups.set(cart.vendor_id, group);
  }
  const productSubtotal = [...groups.values()].reduce((sum, group) => sum + group.subtotal, 0);
  const discount = [...groups.values()].reduce((sum, group) => sum + couponDiscount(group.eligibleSubtotal, group.coupon), 0);
  const tax = [...groups.values()].reduce((sum, group) => sum + group.tax, 0);
  const address = (addresses ?? []).find((item) => item.is_default) ?? addresses?.[0];
  const zones = config?.zones ?? [];
  let delivery = 0;
  for (const [vendorId, group] of groups) {
    const matches = address ? zones.filter((zone) => zone.name.trim().toLocaleLowerCase() === address.city.trim().toLocaleLowerCase() && (!zone.vendor_id || zone.vendor_id === vendorId)) : [];
    const zone = matches.sort((a, b) => Number(Boolean(b.vendor_id)) - Number(Boolean(a.vendor_id)))[0];
    let fee = config?.shipping_enabled ? Number(zone?.fee ?? config.default_delivery_fee ?? 0) : 0;
    if ((zone?.free_shipping_minimum !== null && zone?.free_shipping_minimum !== undefined && group.subtotal >= Number(zone.free_shipping_minimum)) || (config?.free_shipping_enabled && group.subtotal >= Number(config.free_shipping_minimum))) fee = 0;
    if (config && !config.shipping_enabled) fee = 0;
    delivery += Math.max(0, fee);
  }
  if (config?.shipping_enabled && !config.methods?.length) delivery = 0;
  const total = Math.max(0, productSubtotal + tax + delivery - discount);
  const methods = config?.methods ?? [];
  const errorMessages: Record<string, string> = {
    address: "اختر عنوان توصيل صالحاً أو أضف عنواناً جديداً.",
    phone: "أدخل رقم هاتف صحيحاً لإتمام الطلب.",
    payment: "اختر وسيلة دفع مفعّلة.",
    order: "تعذر إنشاء الطلب. تحقق من المخزون والحد الأدنى ومنطقة التوصيل ثم حاول مجدداً.",
  };

  return <section className="mx-auto max-w-3xl px-4 py-8">
    <h1 className="text-2xl font-black">إتمام الطلب</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">يتم التحقق من السعر والخصم ووسيلة الدفع ورسوم التوصيل مجدداً داخل معاملة قاعدة البيانات قبل إنشاء الطلب.</p>
    {issue ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm text-orange-900">{errorMessages[issue] ?? errorMessages.order}</p> : null}
    {configResult.error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm text-orange-900">تعذر تحميل خيارات الدفع والتوصيل؛ لا يمكن تأكيد الطلب حالياً.</p> : null}
    <form action={createParentOrder} className="mt-6 grid gap-5 rounded-2xl border border-[var(--line)] p-5">
      <section><h2 className="font-extrabold">عنوان التوصيل</h2>{addresses?.length ? <div className="mt-3 grid gap-2">{addresses.map((item, index) => <label key={item.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] p-3"><input required type="radio" name="address_id" value={item.id} defaultChecked={item.is_default || index === 0} className="mt-1 accent-[#f7941d]" /><span><b>{item.label}</b><span className="block text-sm text-[var(--muted)]">{item.line1}، {item.city}</span></span></label>)}</div> : <p className="mt-3 text-sm text-[var(--muted)]">أضف عنوانك لإتمام الطلب.</p>}</section>
      <section><h2 className="font-extrabold">وسيلة الدفع</h2>{methods.length ? <div className="mt-3 grid gap-2">{methods.map((method, index) => <label key={method.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--line)] p-3"><input required type="radio" name="payment_method" value={method.id} defaultChecked={index === 0} className="mt-1 accent-[#f7941d]" /><span className="min-w-0 flex-1"><b>{method.label}</b>{method.description ? <span className="mt-1 block text-sm text-[var(--muted)]">{method.description}</span> : null}{method.account ? <span dir="ltr" className="mt-2 block text-sm font-bold">{method.account}{method.account_name ? ` · ${method.account_name}` : ""}</span> : null}{method.instructions ? <span className="mt-1 block text-xs leading-5 text-[var(--muted)]">{method.instructions}</span> : null}{safeRemoteImage(method.qr_url) ? <Image src={safeRemoteImage(method.qr_url)!} alt="رمز التحويل" width={120} height={120} className="mt-2 rounded-lg" /> : null}</span></label>)}</div> : <p className="mt-3 text-sm text-red-700">لا توجد وسائل دفع مفعّلة. تواصل مع الإدارة.</p>}</section>
      <label className="grid gap-1.5 text-sm font-bold">رقم الهاتف للتواصل عند الطلب<input name="customer_phone" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" required minLength={7} maxLength={24} defaultValue={profile?.phone ?? ""} placeholder="مثال: 01012345678 أو ‎+201012345678" className="rounded-xl border border-[var(--line)] p-3 text-left font-normal" /><span className="text-xs font-normal text-[var(--muted)]">أدخل رقمًا يمكن للمتجر التواصل معك عليه.</span></label>
      <label className="grid gap-1.5 text-sm font-bold">ملاحظات للمتجر (اختياري)<textarea name="notes" rows={3} maxLength={1000} className="rounded-xl border border-[var(--line)] p-3 font-normal" /></label>
      <section className="grid gap-2 rounded-xl bg-[var(--surface)] p-4 text-sm"><h2 className="font-extrabold">ملخص الفاتورة التقديري</h2><p className="flex justify-between"><span>المنتجات</span><b>{formatPrice(productSubtotal)}</b></p><p className="flex justify-between"><span>الضريبة</span><b>{formatPrice(tax)}</b></p><p className="flex justify-between"><span>الخصم</span><b>−{formatPrice(discount)}</b></p><p className="flex justify-between"><span>التوصيل التقديري</span><b>{formatPrice(delivery)}</b></p><p className="flex justify-between border-t border-[var(--line)] pt-2 text-base"><span className="font-extrabold">الإجمالي التقديري</span><b>{formatPrice(total)}</b></p><p className="text-xs text-[var(--muted)]">قد تتغير رسوم التوصيل عند اختيار عنوان مختلف. المبلغ النهائي يحسبه الخادم.</p></section>
      {addresses?.length && methods.length ? <button className="w-full rounded-xl bg-[var(--brand-orange)] px-5 py-3 font-extrabold text-white">تأكيد الطلب</button> : null}
    </form>
    <details className="mt-4 rounded-2xl border border-[var(--line)] p-5"><summary className="cursor-pointer font-extrabold">إضافة عنوان جديد</summary><form action={createAddress} className="mt-4 grid gap-3 sm:grid-cols-2"><input name="label" defaultValue="المنزل" required aria-label="اسم العنوان" className="rounded-xl border border-[var(--line)] px-3 py-3" /><input name="city" required placeholder="المحافظة أو المدينة" aria-label="المحافظة أو المدينة" className="rounded-xl border border-[var(--line)] px-3 py-3" /><input name="line1" required placeholder="العنوان بالتفصيل" aria-label="العنوان بالتفصيل" className="rounded-xl border border-[var(--line)] px-3 py-3 sm:col-span-2" /><input name="line2" placeholder="علامة مميزة (اختياري)" aria-label="علامة مميزة" className="rounded-xl border border-[var(--line)] px-3 py-3 sm:col-span-2" /><button className="rounded-xl border border-[var(--line)] px-4 py-3 text-sm font-bold sm:col-span-2">حفظ العنوان</button></form></details>
    <Link href="/cart" className="mt-5 inline-block text-sm font-bold text-[var(--brand-orange)]">العودة إلى السلة</Link>
  </section>;
}

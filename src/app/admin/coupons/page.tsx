import { requireAdminPermission } from "@/lib/auth";
import { createAdminCoupon, setAdminCouponStatus, updateAdminCoupon } from "@/app/actions";
import { displayText, statusLabel } from "@/lib/localization";
import { formatPrice } from "@/lib/marketplace";

export const dynamic = "force-dynamic";
const formatDate = (value: string | null) => value ? new Date(value).toLocaleString("ar-EG") : "بلا تاريخ انتهاء";
type ScopeOption = { id: string; name: unknown; vendor?: { business_name: string } | { business_name: string }[] | null };
function nameOf(value: unknown) {
  return typeof value === "string" ? displayText(value) : value && typeof value === "object" ? displayText(String((value as Record<string, unknown>).ar || (value as Record<string, unknown>).en || "")) : "";
}
function CouponScopeFields({ categories, products, categoryId = "", productId = "" }: { categories: ScopeOption[]; products: ScopeOption[]; categoryId?: string; productId?: string }) {
  return <>
    <label className="grid gap-1 text-sm font-bold">تخصيص لقسم (اختياري)<select name="category_id" defaultValue={categoryId} className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"><option value="">كل أقسام المتجر</option>{categories.map((category) => <option key={category.id} value={category.id}>{nameOf(category.name)}</option>)}</select></label>
    <label className="grid gap-1 text-sm font-bold">تخصيص لمنتج (اختياري)<select name="product_id" defaultValue={productId} className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"><option value="">كل منتجات المتجر</option>{products.map((product) => { const store = Array.isArray(product.vendor) ? product.vendor[0] : product.vendor; return <option key={product.id} value={product.id}>{nameOf(product.name)} · {displayText(store?.business_name)}</option>; })}</select></label>
    <p className="text-xs text-[var(--muted)] sm:col-span-2">اختر قسماً أو منتجاً واحداً، أو اترك الحقلين فارغين لتطبيق الخصم على كامل المتجر.</p>
  </>;
}

export default async function AdminCouponsPage({ searchParams }: { searchParams: Promise<{ error?: string; created?: string; saved?: string }> }) {
  const { db } = await requireAdminPermission("marketing.manage");
  const params = await searchParams;
  const [{ data: stores }, { data: coupons, error }, { data: categories }, { data: products }, { data: summaries }] = await Promise.all([
    db.from("vendors").select("id,business_name").eq("status", "approved").order("business_name"),
    db.from("coupons").select("id,code,vendor_id,category_id,product_id,discount_type,discount_value,min_order_amount,max_discount_amount,starts_at,ends_at,usage_limit,used_count,per_customer_limit,is_active,vendor:vendors(business_name)").order("created_at", { ascending: false }).limit(200),
    db.from("categories").select("id,name").eq("is_active", true).order("sort_order").limit(500),
    db.from("products").select("id,name,vendor_id,vendor:vendors(business_name)").order("created_at", { ascending: false }).limit(1000),
    db.rpc("get_admin_coupon_summaries"),
  ]);
  const categoryOptions = (categories ?? []) as ScopeOption[];
  const productOptions = (products ?? []) as ScopeOption[];
  const storeOptions = stores ?? [];
  const summaryByCoupon = new Map<string, { coupon_id: string; usage_count: number; discount_total: number }>((summaries ?? []).map((row: { coupon_id: string; usage_count: number; discount_total: number }) => [row.coupon_id, row]));
  return <>
    <h1 className="text-2xl font-black">أكواد الخصم</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">يخص كل كوبون متجراً واحداً، ويمكن تخصيصه بقسم أو منتج. يُعاد التحقق من الأهلية داخل معاملة الطلب.</p>
    {params.created ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم إنشاء الكوبون.</p> : null}
    {params.saved ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم تحديث الكوبون.</p> : null}
    {params.error ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">تعذر حفظ الكوبون. راجع المتجر والنطاق والقيم؛ نطاق الكوبون المستخدم لا يمكن تغييره.</p> : null}
    <form action={createAdminCoupon} className="mt-5 grid gap-3 rounded-2xl border border-[var(--line)] p-4 sm:grid-cols-2">
      <label className="grid gap-1 text-sm font-bold">الكود<input name="code" required minLength={3} maxLength={40} pattern="[A-Za-z0-9_\-]+" className="rounded-xl border border-[var(--line)] px-3 py-2.5 uppercase font-normal"/></label>
      <label className="grid gap-1 text-sm font-bold">المتجر<select name="vendor_id" required className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"><option value="">اختر متجراً معتمداً</option>{storeOptions.map((store) => <option key={store.id} value={store.id}>{displayText(store.business_name)}</option>)}</select></label>
      <CouponScopeFields categories={categoryOptions} products={productOptions}/>
      <label className="grid gap-1 text-sm font-bold">نوع الخصم<select name="discount_type" className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"><option value="percentage">نسبة مئوية</option><option value="fixed">قيمة ثابتة</option></select></label>
      <label className="grid gap-1 text-sm font-bold">قيمة الخصم<input name="discount_value" type="number" min="0.01" step="0.01" required className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"/><span className="text-xs font-normal text-[var(--muted)]">للنسبة المئوية، أدخل قيمة لا تتجاوز 100.</span></label>
      <label className="grid gap-1 text-sm font-bold">الحد الأدنى للعناصر المؤهلة<input name="min_order_amount" type="number" min="0" step="0.01" defaultValue="0" className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"/></label>
      <label className="grid gap-1 text-sm font-bold">أقصى قيمة للخصم (اختياري)<input name="max_discount_amount" type="number" min="0.01" step="0.01" className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"/></label>
      <label className="grid gap-1 text-sm font-bold">حد الاستخدام الكلي<input name="usage_limit" type="number" min="1" step="1" className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"/></label>
      <label className="grid gap-1 text-sm font-bold">حد لكل عميل<input name="per_customer_limit" type="number" min="1" step="1" className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"/></label>
      <label className="grid gap-1 text-sm font-bold">يبدأ<input name="starts_at" type="datetime-local" className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"/></label>
      <label className="grid gap-1 text-sm font-bold">ينتهي<input name="ends_at" type="datetime-local" className="rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal"/></label>
      <button className="rounded-xl bg-[var(--brand-orange)] px-4 py-3 font-bold text-white sm:col-span-2">إنشاء الكوبون</button>
    </form>
    <h2 className="mt-8 text-lg font-black">الكوبونات المحفوظة</h2>
    {error ? <p role="alert" className="mt-3 text-sm text-red-700">تعذر جلب الكوبونات.</p> : coupons?.length ? <div className="mt-3 grid gap-2">{coupons.map((coupon) => {
      const store = Array.isArray(coupon.vendor) ? coupon.vendor[0] : coupon.vendor;
      const scopeLabel = coupon.product_id ? "منتج محدد" : coupon.category_id ? "قسم محدد" : "كل منتجات المتجر";
      const summary = summaryByCoupon.get(coupon.id);
      return <details key={coupon.id} className="rounded-xl border border-[var(--line)] p-3">
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3"><span><strong>{coupon.code} · {coupon.discount_type === "percentage" ? `${coupon.discount_value}%` : `${coupon.discount_value} جنيه`}</strong><span className="mt-1 block text-xs text-[var(--muted)]">{displayText(store?.business_name) || "—"} · {scopeLabel} · {summary?.usage_count ?? coupon.used_count}/{coupon.usage_limit ?? "∞"} استخدام · خصومات فعلية {formatPrice(Number(summary?.discount_total ?? 0))} · {formatDate(coupon.ends_at)} · {coupon.is_active ? statusLabel("active") : statusLabel("inactive")}</span></span><span className="text-xs font-bold text-[var(--brand-orange)]">تعديل</span></summary>
        <form action={updateAdminCoupon} className="mt-4 grid gap-3 border-t border-[var(--line)] pt-4 sm:grid-cols-2">
          <input type="hidden" name="coupon_id" value={coupon.id}/>
          <label className="grid gap-1 text-sm font-bold">الكود<input name="code" required minLength={3} maxLength={40} pattern="[A-Za-z0-9_\-]+" defaultValue={coupon.code} className="rounded-xl border border-[var(--line)] px-3 py-2 font-normal uppercase"/></label>
          <label className="grid gap-1 text-sm font-bold">المتجر<select name="vendor_id" required defaultValue={coupon.vendor_id} className="rounded-xl border border-[var(--line)] px-3 py-2 font-normal">{storeOptions.map((option) => <option key={option.id} value={option.id}>{displayText(option.business_name)}</option>)}</select></label>
          <CouponScopeFields categories={categoryOptions} products={productOptions} categoryId={coupon.category_id ?? ""} productId={coupon.product_id ?? ""}/>
          <label className="grid gap-1 text-sm font-bold">نوع الخصم<select name="discount_type" defaultValue={coupon.discount_type} className="rounded-xl border border-[var(--line)] px-3 py-2 font-normal"><option value="percentage">نسبة مئوية</option><option value="fixed">قيمة ثابتة</option></select></label>
          <label className="grid gap-1 text-sm font-bold">قيمة الخصم<input name="discount_value" type="number" min="0.01" step="0.01" required defaultValue={coupon.discount_value} className="rounded-xl border border-[var(--line)] px-3 py-2 font-normal"/></label>
          <label className="grid gap-1 text-sm font-bold">الحد الأدنى<input name="min_order_amount" type="number" min="0" step="0.01" defaultValue={coupon.min_order_amount} className="rounded-xl border border-[var(--line)] px-3 py-2 font-normal"/></label>
          <label className="grid gap-1 text-sm font-bold">الحد الأقصى للخصم<input name="max_discount_amount" type="number" min="0.01" step="0.01" defaultValue={coupon.max_discount_amount ?? ""} className="rounded-xl border border-[var(--line)] px-3 py-2 font-normal"/></label>
          <label className="grid gap-1 text-sm font-bold">حد الاستخدام<input name="usage_limit" type="number" min="1" step="1" defaultValue={coupon.usage_limit ?? ""} className="rounded-xl border border-[var(--line)] px-3 py-2 font-normal"/></label>
          <label className="grid gap-1 text-sm font-bold">حد لكل عميل<input name="per_customer_limit" type="number" min="1" step="1" defaultValue={coupon.per_customer_limit ?? ""} className="rounded-xl border border-[var(--line)] px-3 py-2 font-normal"/></label>
          <label className="grid gap-1 text-sm font-bold">يبدأ<input name="starts_at" type="datetime-local" required defaultValue={new Date(coupon.starts_at).toISOString().slice(0, 16)} className="rounded-xl border border-[var(--line)] px-3 py-2 font-normal"/></label>
          <label className="grid gap-1 text-sm font-bold">ينتهي<input name="ends_at" type="datetime-local" defaultValue={coupon.ends_at ? new Date(coupon.ends_at).toISOString().slice(0, 16) : ""} className="rounded-xl border border-[var(--line)] px-3 py-2 font-normal"/></label>
          <button className="rounded-xl bg-[var(--brand-orange)] px-4 py-2 font-bold text-white">حفظ التعديلات</button>
        </form>
        <form action={setAdminCouponStatus} className="mt-3"><input type="hidden" name="coupon_id" value={coupon.id}/><button name="is_active" value={coupon.is_active ? "false" : "true"} className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-bold">{coupon.is_active ? "إيقاف الكوبون" : "تفعيل الكوبون"}</button></form>
      </details>;
    })}</div> : <p className="mt-3 rounded-xl border border-dashed border-[var(--line)] p-6 text-center text-sm">لا توجد كوبونات بعد.</p>}
  </>;
}

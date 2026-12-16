import Link from "next/link";
import { requireMerchant } from "@/lib/auth";
import { localized } from "@/lib/marketplace";
import { adjustMerchantInventory } from "@/app/actions";
import { INVENTORY_MODE_LABELS, type InventoryMode, type ProductInventoryRow } from "@/lib/inventory";
export const dynamic = "force-dynamic";

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ adjusted?: string; error?: string }> }) {
  const { db, vendor } = await requireMerchant();
  const params = await searchParams;
  const [{ data: productRows, error: productError }, { data: movements, error: movementError }] = await Promise.all([
    db.from("products").select("id,name,is_available").eq("vendor_id", vendor.id).order("created_at", { ascending: false }).limit(200),
    db.from("inventory_movements").select("id,product_id,quantity_before,quantity_after,quantity_delta,reason,created_at,product:products(name)").eq("vendor_id", vendor.id).order("created_at", { ascending: false }).limit(30),
  ]);
  const { data: inventory, error: inventoryError } = productRows?.length ? await db.rpc("get_authorized_product_inventory", {
    p_vendor_id: vendor.id,
    p_product_ids: productRows.map((product) => product.id),
    p_stock_filter: null,
  }) : { data: [], error: null };
  const inventoryById = new Map<string, number>(((inventory ?? []) as ProductInventoryRow[]).map((row) => [row.product_id, row.stock_quantity]));
  const products = (productRows ?? []).map((product) => ({ ...product, stock_quantity: inventoryById.get(product.id) ?? 0 }));
  const error = productError || inventoryError;
  const tracksStock = vendor.inventory_mode === "tracked";
  const low = tracksStock ? (products ?? []).filter((product) => product.stock_quantity <= 5).length : 0;
  return <>
    <h1 className="text-2xl font-black">المخزون</h1>
    {params.adjusted ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم تحديث الكمية وتسجيل الحركة.</p> : null}{params.error ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">لم ينجح تعديل المخزون. تحقق من الكمية وسبب التعديل.</p> : null}
    <p className="mt-2 text-sm text-[var(--muted)]">{tracksStock ? "كل تغيير في كميات المنتجات يُسجّل تلقائياً." : `طريقة المتجر: ${INVENTORY_MODE_LABELS[vendor.inventory_mode as InventoryMode]}. الكمية اختيارية لأغراضك الداخلية ولا تؤثر على البيع.`}</p>
    <div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-xl border border-[var(--line)] p-4"><p className="text-xs text-[var(--muted)]">المنتجات</p><p className="mt-1 text-2xl font-black">{products?.length ?? 0}</p></div><div className="rounded-xl border border-[var(--line)] p-4"><p className="text-xs text-[var(--muted)]">{tracksStock ? "منخفضة المخزون" : "طريقة الإدارة"}</p><p className="mt-1 text-lg font-black">{tracksStock ? low : INVENTORY_MODE_LABELS[vendor.inventory_mode as InventoryMode]}</p></div></div>
    {error ? <p role="alert" className="mt-4 text-sm text-[var(--muted)]">تعذر تحميل المخزون.</p> : products?.length ? <div className="mt-5 overflow-x-auto rounded-2xl border border-[var(--line)]"><table className="w-full min-w-[34rem] text-right text-sm"><thead className="bg-[var(--surface)]"><tr><th className="p-3">المنتج</th><th className="p-3">الكمية</th><th className="p-3">الحالة</th><th className="p-3">الإجراء</th></tr></thead><tbody>{products.map((product) => <tr key={product.id} className="border-t border-[var(--line)]"><td className="p-3 font-bold">{localized(product.name)}</td><td className={`p-3 font-extrabold ${product.stock_quantity <= 5 ? "text-red-600" : ""}`}>{product.stock_quantity}</td><td className="p-3">{product.is_available ? "متاح" : "موقف"}</td><td className="p-3"><Link href={`/merchant/products/${product.id}/edit`} className="font-bold text-[var(--brand-orange)]">تعديل</Link></td></tr>)}</tbody></table></div> : <p className="mt-5 rounded-xl border border-dashed border-[var(--line)] p-7 text-center text-sm">أضف المنتجات لبدء متابعة المخزون.</p>}
    <h2 className="mt-8 text-lg font-black">تسوية الكميات</h2><form action={adjustMerchantInventory} className="mt-3 grid gap-2 rounded-xl border border-[var(--line)] p-3 sm:grid-cols-[1.5fr_8rem_7rem_1fr_auto]"><label className="sr-only" htmlFor="merchant-inventory-product">المنتج</label><select id="merchant-inventory-product" name="product_id" required className="rounded-lg border border-[var(--line)] px-2 py-2 text-sm"><option value="">اختر المنتج</option>{(products ?? []).map((product) => <option key={product.id} value={product.id}>{localized(product.name)} · {product.stock_quantity}</option>)}</select><select name="direction" className="rounded-lg border border-[var(--line)] px-2 py-2 text-sm"><option value="add">إضافة</option><option value="remove">خصم</option></select><input name="quantity" type="number" min="1" max="1000000" required placeholder="الكمية" className="rounded-lg border border-[var(--line)] px-2 py-2 text-sm"/><input name="reason" required maxLength={240} placeholder="سبب التعديل" className="rounded-lg border border-[var(--line)] px-2 py-2 text-sm"/><button className="rounded-lg bg-[var(--ink)] px-3 py-2 text-xs font-bold text-white">حفظ</button></form>
    <h2 className="mt-8 text-lg font-black">آخر حركات المخزون</h2>
    {movementError ? <p role="status" className="mt-3 text-sm text-[var(--muted)]">سجل الحركات غير متاح بعد. حدّث قاعدة البيانات.</p> : movements?.length ? <div className="mt-3 grid gap-2">{movements.map((movement) => { const p = Array.isArray(movement.product) ? movement.product[0] : movement.product; return <div key={movement.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] p-3 text-sm"><span className="font-bold">{localized(p?.name)} · {movement.reason}</span><span>{movement.quantity_before} → {movement.quantity_after} ({movement.quantity_delta > 0 ? "+" : ""}{movement.quantity_delta})</span><time className="text-xs text-[var(--muted)]">{new Date(movement.created_at).toLocaleString("ar-EG")}</time></div>; })}</div> : <p className="mt-3 text-sm text-[var(--muted)]">لا توجد حركات مسجلة بعد.</p>}
  </>;
}

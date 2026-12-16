import Link from "next/link";
import { requireAdminPermission } from "@/lib/auth";
import { localized } from "@/lib/marketplace";
import { adjustAdminInventory } from "@/app/actions";
import { INVENTORY_MODE_LABELS, type InventoryMode, type ProductInventoryRow } from "@/lib/inventory";
export const dynamic = "force-dynamic";

export default async function AdminInventoryPage({ searchParams }: { searchParams: Promise<{ adjusted?: string; error?: string }> }) {
  const { db } = await requireAdminPermission("inventory.manage");
  const params = await searchParams;
  const [{ data: productRows, error: productError }, { data: movements, error: movementError }] = await Promise.all([
    db.from("products").select("id,name,is_available,vendor:vendors(business_name,inventory_mode)").order("created_at", { ascending: false }).limit(250),
    db.from("inventory_movements").select("id,product_id,vendor_id,quantity_before,quantity_after,quantity_delta,reason,created_at,vendor:vendors(business_name),product:products(name)").order("created_at", { ascending: false }).limit(80),
  ]);
  const { data: inventory, error: inventoryError } = productRows?.length ? await db.rpc("get_authorized_product_inventory", {
    p_vendor_id: null,
    p_product_ids: productRows.map((product) => product.id),
    p_stock_filter: null,
  }) : { data: [], error: null };
  const inventoryById = new Map<string, number>(((inventory ?? []) as ProductInventoryRow[]).map((row) => [row.product_id, row.stock_quantity]));
  const products = (productRows ?? []).map((product) => ({ ...product, stock_quantity: inventoryById.get(product.id) ?? 0 }));
  const error = productError || inventoryError;
  const low = (products ?? []).filter((product) => {
    const store = Array.isArray(product.vendor) ? product.vendor[0] : product.vendor;
    return store?.inventory_mode === "tracked" && product.stock_quantity <= 5;
  }).length;
  return <>
    <h1 className="text-2xl font-black">إدارة المخزون</h1>
    {params.adjusted ? <p role="status" className="mt-3 rounded-xl bg-[#eef5df] p-3 text-sm">تم تحديث الكمية وتسجيل الحركة.</p> : null}{params.error ? <p role="alert" className="mt-3 rounded-xl bg-orange-50 p-3 text-sm">لم ينجح تعديل المخزون. تحقق من الكمية وسبب التعديل.</p> : null}
    <div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-xl border border-[var(--line)] p-4"><p className="text-xs text-[var(--muted)]">منتجات مرتبة</p><p className="mt-1 text-2xl font-black">{products?.length ?? 0}</p></div><div className="rounded-xl border border-[var(--line)] p-4"><p className="text-xs text-[var(--muted)]">مخزون منخفض (\u2264 5)</p><p className="mt-1 text-2xl font-black">{low}</p></div></div>
    {error ? <p role="alert" className="mt-4 text-sm text-red-700">تعذر تحميل المخزون.</p> : <div className="mt-5 overflow-x-auto rounded-2xl border border-[var(--line)]"><table className="w-full min-w-[40rem] text-right text-sm"><thead className="bg-[var(--surface)]"><tr><th className="p-3">المنتج</th><th className="p-3">المتجر وطريقة الإدارة</th><th className="p-3">الكمية الداخلية</th><th className="p-3">الحالة</th><th className="p-3">تعديل</th></tr></thead><tbody>{(products ?? []).map((product) => { const store = Array.isArray(product.vendor) ? product.vendor[0] : product.vendor; const tracked = store?.inventory_mode === "tracked"; return <tr key={product.id} className="border-t border-[var(--line)]"><td className="p-3 font-bold">{localized(product.name)}</td><td className="p-3">{store?.business_name ?? "—"}<span className="block text-xs text-[var(--muted)]">{INVENTORY_MODE_LABELS[(store?.inventory_mode ?? "tracked") as InventoryMode]}</span></td><td className={`p-3 font-bold ${tracked && product.stock_quantity <= 5 ? "text-red-600" : ""}`}>{product.stock_quantity}</td><td className="p-3">{product.is_available ? "متاح" : "موقف"}</td><td className="p-3"><Link href={`/admin/products/${product.id}`} className="font-bold text-[var(--brand-orange)]">تعديل</Link></td></tr>; })}</tbody></table></div>}
    <h2 className="mt-8 text-lg font-black">تسوية مخزون المنتج</h2><form action={adjustAdminInventory} className="mt-3 grid gap-2 rounded-xl border border-[var(--line)] p-3 sm:grid-cols-[1.5fr_8rem_7rem_1fr_auto]"><label className="sr-only" htmlFor="admin-inventory-product">المنتج</label><select id="admin-inventory-product" name="product_id" required className="rounded-lg border border-[var(--line)] px-2 py-2 text-sm"><option value="">اختر المنتج</option>{(products ?? []).map((product) => <option key={product.id} value={product.id}>{localized(product.name)} · {product.stock_quantity}</option>)}</select><select name="direction" className="rounded-lg border border-[var(--line)] px-2 py-2 text-sm"><option value="add">إضافة</option><option value="remove">خصم</option></select><input name="quantity" type="number" min="1" max="1000000" required placeholder="الكمية" className="rounded-lg border border-[var(--line)] px-2 py-2 text-sm"/><input name="reason" required maxLength={240} placeholder="سبب التعديل" className="rounded-lg border border-[var(--line)] px-2 py-2 text-sm"/><button className="rounded-lg bg-[var(--ink)] px-3 py-2 text-xs font-bold text-white">حفظ</button></form>
    <h2 className="mt-8 text-lg font-black">سجل الحركات</h2>
    {movementError ? <p role="status" className="mt-3 text-sm text-[var(--muted)]">يتطلب سجل الحركات تطبيق تحديث قاعدة البيانات.</p> : movements?.length ? <div className="mt-3 grid gap-2">{movements.map((movement) => { const store = Array.isArray(movement.vendor) ? movement.vendor[0] : movement.vendor; const product = Array.isArray(movement.product) ? movement.product[0] : movement.product; return <div key={movement.id} className="flex flex-wrap justify-between gap-2 rounded-xl border border-[var(--line)] p-3 text-sm"><span className="font-bold">{localized(product?.name)} · {store?.business_name} · {movement.reason}</span><span>{movement.quantity_before} → {movement.quantity_after} ({movement.quantity_delta > 0 ? "+" : ""}{movement.quantity_delta})</span><time className="text-xs text-[var(--muted)]">{new Date(movement.created_at).toLocaleString("ar-EG")}</time></div>; })}</div> : <p className="mt-3 text-sm text-[var(--muted)]">لا توجد حركات مسجلة بعد.</p>}
  </>;
}

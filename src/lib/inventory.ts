export const INVENTORY_MODES = ["tracked", "made_to_order", "untracked"] as const;

export type InventoryMode = (typeof INVENTORY_MODES)[number];
export type ProductInventoryRow = {
  product_id: string;
  vendor_id: string;
  stock_quantity: number;
  inventory_mode: InventoryMode;
};

export function isMissingInventoryModeColumn(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  const mentionsInventoryMode = /inventory_mode/i.test(error.message ?? "");
  return mentionsInventoryMode && (
    error.code === "42703"
    || (error.code === "PGRST204" && /column|schema cache/i.test(error.message ?? ""))
  );
}

export function isInventoryMode(value: string): value is InventoryMode {
  return INVENTORY_MODES.includes(value as InventoryMode);
}

export function tracksInventory(mode: InventoryMode) {
  return mode === "tracked";
}

export function canPurchaseProduct(mode: InventoryMode, isAvailable: boolean, inStock: boolean) {
  return isAvailable && (!tracksInventory(mode) || inStock);
}

export const INVENTORY_MODE_LABELS: Record<InventoryMode, string> = {
  tracked: "إدارة مخزون فعلي",
  made_to_order: "تجهيز المنتجات حسب الطلب",
  untracked: "بيع دون تتبع الكمية",
};

export const INVENTORY_MODE_DESCRIPTIONS: Record<InventoryMode, string> = {
  tracked: "تُخصم الكمية عند تأكيد الطلب، ويتوقف الشراء عند نفادها.",
  made_to_order: "لا تشترط كمية للبيع ولا تخصم عند الطلب؛ حدّد توفر كل منتج يدوياً.",
  untracked: "لا تُدار كميات للمنتجات؛ يعتمد البيع على حالة توفر المنتج.",
};

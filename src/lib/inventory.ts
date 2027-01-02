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

export function isMissingAuthorizedProductInventoryFunction(error: { code?: string; message?: string } | null) {
  const message = error?.message ?? "";
  return error?.code === "PGRST202"
    && /get_authorized_product_inventory/i.test(message)
    && /(schema cache|could not find|searched for)/i.test(message);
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

export type ProductAvailabilityVariant = {
  is_available: boolean;
};

export function isCatalogProductAvailable({
  catalogScope,
  inventoryMode,
  isAvailable,
  inStock,
  variants,
}: {
  catalogScope: "local" | "global";
  inventoryMode: InventoryMode;
  isAvailable: boolean;
  inStock: boolean;
  variants?: readonly ProductAvailabilityVariant[] | null;
}) {
  if (!isAvailable) return false;
  const activeVariantCount = (variants ?? []).filter((variant) => variant.is_available).length;
  if (catalogScope === "global") {
    return activeVariantCount > 0 || !variants?.length;
  }
  if (activeVariantCount === 0 && (variants?.length ?? 0) > 0) return false;
  return !tracksInventory(inventoryMode) || inStock;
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

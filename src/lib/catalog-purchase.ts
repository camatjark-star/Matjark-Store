export type CatalogProductIdentity = {
  catalog_scope?: "local" | "global" | null;
  vendor_id?: string | null;
  local_store_id?: string | null;
};

export type CartSourceIdentity =
  | { kind: "merchant"; vendorId: string }
  | { kind: "platform_local"; localStoreId: string }
  | { kind: "global" };

export function getCartSourceIdentity(product: CatalogProductIdentity): CartSourceIdentity | null {
  const vendorId = product.vendor_id ?? null;
  const localStoreId = product.local_store_id ?? null;

  if (product.catalog_scope === "global") {
    return vendorId === null && localStoreId === null ? { kind: "global" } : null;
  }

  if (product.catalog_scope !== "local") return null;
  if (vendorId && !localStoreId) return { kind: "merchant", vendorId };
  if (!vendorId && localStoreId) return { kind: "platform_local", localStoreId };
  return null;
}

export function cartSourceKey(identity: CartSourceIdentity) {
  switch (identity.kind) {
    case "merchant": return `merchant:${identity.vendorId}`;
    case "platform_local": return `platform-local:${identity.localStoreId}`;
    case "global": return "global";
  }
}

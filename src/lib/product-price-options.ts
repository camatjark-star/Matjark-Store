export type ProductPriceOption = {
  id?: string;
  name: string;
  price: string;
  is_available: boolean;
  is_default: boolean;
  sort_order: number;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const pricePattern = /^\d{1,10}(?:\.\d{1,2})?$/;

export function parseProductPriceOptions(value: unknown): ProductPriceOption[] | null {
  if (!Array.isArray(value) || value.length > 50) return null;
  const options: ProductPriceOption[] = [];

  for (const [index, raw] of value.entries()) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const option = raw as Record<string, unknown>;
    const id = typeof option.id === "string" && option.id ? option.id : undefined;
    const name = typeof option.name === "string" ? option.name.trim() : "";
    const price = typeof option.price === "number" ? String(option.price) : typeof option.price === "string" ? option.price.trim() : "";
    const isAvailable = option.is_available === undefined ? true : option.is_available;
    const isDefault = option.is_default === true;
    const sortOrder = option.sort_order === undefined ? index : option.sort_order;

    if ((id && !uuidPattern.test(id)) || !name || name.length > 120 || !pricePattern.test(price)
      || !Number.isFinite(Number(price)) || Number(price) <= 0
      || typeof isAvailable !== "boolean" || typeof sortOrder !== "number"
      || !Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 50_000) return null;

    options.push({ ...(id ? { id } : {}), name, price, is_available: isAvailable, is_default: isDefault, sort_order: sortOrder });
  }

  const active = options.filter((option) => option.is_available);
  if (active.length && (active.filter((option) => option.is_default).length !== 1
    || options.some((option) => option.is_default && !option.is_available))) return null;
  if (!active.length && options.some((option) => option.is_default)) return null;
  if (new Set(options.flatMap((option) => option.id ? [option.id] : [])).size !== options.filter((option) => option.id).length) return null;
  return options;
}

export function getDefaultProductPrice(options: ProductPriceOption[]) {
  return options.find((option) => option.is_available && option.is_default)?.price;
}

export function priceOptionsFitDiscount(options: ProductPriceOption[], basePrice: number, discountPrice: number | null) {
  if (discountPrice === null || discountPrice >= basePrice) return true;
  const discountDelta = discountPrice - basePrice;
  return options.filter((option) => option.is_available)
    .every((option) => Number(option.price) + discountDelta > 0);
}

export function getEffectiveOptionPrice(basePrice: number, discountPrice: number | null, priceDelta: number) {
  const discountDelta = discountPrice !== null && discountPrice < basePrice ? discountPrice - basePrice : 0;
  return Number((basePrice + priceDelta + discountDelta).toFixed(2));
}

export function requiresPriceSelection(activeVariantCount: number) {
  return activeVariantCount > 1;
}

export function hasPurchasablePriceOption(options: readonly { is_available: boolean }[] | null | undefined) {
  return !options?.length || options.some((option) => option.is_available);
}

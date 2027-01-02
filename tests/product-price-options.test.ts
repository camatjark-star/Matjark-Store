import test from "node:test";
import assert from "node:assert/strict";
import { getEffectiveOptionPrice, hasPurchasablePriceOption, parseProductPriceOptions, requiresPriceSelection } from "../src/lib/product-price-options";
import { isCatalogProductAvailable } from "../src/lib/inventory";

test("validates a single price and named multiple-price options", () => {
  const single = parseProductPriceOptions([]);
  assert.deepEqual(single, []);

  const multiple = parseProductPriceOptions([
    { name: "صغير", price: "40", is_available: true, is_default: true, sort_order: 0 },
    { name: "كبير", price: "60", is_available: true, is_default: false, sort_order: 1 },
  ]);
  assert.equal(multiple?.length, 2);
  assert.equal(getEffectiveOptionPrice(50, 45, 10), 55);
});

test("rejects ambiguous defaults, inactive defaults, and duplicate option IDs", () => {
  const base = { name: "صغير", price: "40", is_available: true, sort_order: 0 };
  assert.equal(parseProductPriceOptions([
    { ...base, is_default: true },
    { ...base, name: "كبير", is_default: true, sort_order: 1 },
  ]), null);
  assert.equal(parseProductPriceOptions([{ ...base, is_available: false, is_default: true }]), null);
  assert.equal(parseProductPriceOptions([
    { ...base, id: "00000000-0000-4000-8000-000000000001", is_default: true },
    { ...base, id: "00000000-0000-4000-8000-000000000001", sort_order: 1, is_default: false },
  ]), null);
});

test("requires selection only for multiple active price variants", () => {
  assert.equal(requiresPriceSelection(0), false);
  assert.equal(requiresPriceSelection(1), false);
  assert.equal(requiresPriceSelection(2), true);
});

test("only products with no options or at least one available option can be purchased", () => {
  assert.equal(hasPurchasablePriceOption(undefined), true);
  assert.equal(hasPurchasablePriceOption([]), true);
  assert.equal(hasPurchasablePriceOption([{ is_available: true }, { is_available: false }]), true);
  assert.equal(hasPurchasablePriceOption([{ is_available: false }, { is_available: false }]), false);
});

test("global availability follows active variants even when the base stock snapshot is stale", () => {
  assert.equal(isCatalogProductAvailable({
    catalogScope: "global",
    inventoryMode: "tracked",
    isAvailable: true,
    inStock: false,
    variants: [{ is_available: true }],
  }), true);
  assert.equal(isCatalogProductAvailable({
    catalogScope: "global",
    inventoryMode: "tracked",
    isAvailable: true,
    inStock: true,
    variants: [{ is_available: false }, { is_available: false }],
  }), false);
});

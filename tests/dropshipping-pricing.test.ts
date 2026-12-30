import test from "node:test";
import assert from "node:assert/strict";
import { calculateGlobalSellingPrice, resolveGlobalPriceRule, type GlobalPriceRule } from "../src/lib/dropshipping/pricing";
import { dropshippingProviders, hasProviderCapability, providerStatusLabel } from "../src/lib/dropshipping/providers";

test("calculates landed cost and percentage profit using decimal arithmetic", () => {
  const result = calculateGlobalSellingPrice({
    supplierProductCost: "500.00",
    internationalShipping: "100.00",
    exchangeRateToEgp: "1.00000000",
  }, { scope: "global", percentage: "25" });
  assert.deepEqual(result, {
    landedCostEgp: "600.00",
    sellingPriceEgp: "750.00",
    expectedProfitEgp: "150.00",
    ruleScope: "global",
    lossApproved: false,
  });
});

test("converts foreign cost, adds known fees and applies minimum profit", () => {
  const result = calculateGlobalSellingPrice({
    supplierProductCost: "12.50",
    internationalShipping: "2.50",
    exchangeRateToEgp: "50.00000000",
    customsAndImportFeesEgp: "25.00",
    paymentFeesEgp: "7.50",
  }, { scope: "supplier", percentage: "5", minimumProfitEgp: "100" });
  assert.equal(result.landedCostEgp, "782.50");
  assert.equal(result.sellingPriceEgp, "882.50");
});

test("rejects a manual sale below known landed cost unless loss is explicitly allowed", () => {
  const input = { supplierProductCost: "100", internationalShipping: "10", exchangeRateToEgp: "1" };
  assert.throws(() => calculateGlobalSellingPrice(input, { scope: "product", manualSellingPriceEgp: "99" }), /SELLING_PRICE_BELOW_LANDED_COST/);
  assert.equal(calculateGlobalSellingPrice(input, { scope: "product", manualSellingPriceEgp: "99", allowLoss: true }).expectedProfitEgp, "-11.00");
});

test("resolves the most specific configured rule before provider and global rules", () => {
  const rules: GlobalPriceRule[] = [
    { scope: "global", percentage: "5" },
    { scope: "supplier", scopeId: "supplier-1", percentage: "10" },
    { scope: "product", scopeId: "product-1", percentage: "15" },
    { scope: "variant", scopeId: "variant-1", percentage: "20" },
  ];
  assert.equal(resolveGlobalPriceRule(rules, { productId: "product-1", supplierId: "supplier-1", providerCode: "alibaba", variantId: "variant-1" })?.scope, "variant");
  assert.equal(resolveGlobalPriceRule(rules, { productId: "product-1", supplierId: "supplier-1", providerCode: "alibaba" })?.scope, "product");
});

test("does not advertise provider capabilities before official access is enabled", () => {
  assert.equal(hasProviderCapability("aliexpress", "create_supplier_order"), false);
  assert.equal(dropshippingProviders.aliexpress.readiness, "unsupported_current_api");
  assert.equal(providerStatusLabel(dropshippingProviders.dsers.readiness), "بانتظار اعتماد المنصة");
});

test("includes supplier shipping, the exchange rate, and known fees in product landed cost", () => {
  const result = calculateGlobalSellingPrice({
    supplierProductCost: "10.00",
    internationalShipping: "2.00",
    exchangeRateToEgp: "50",
    customsAndImportFeesEgp: "25",
  }, { scope: "global", percentage: "20" });
  assert.equal(result.landedCostEgp, "625.00");
  assert.equal(result.sellingPriceEgp, "750.00");
});

test("pricing rejects malformed costs and zero exchange rates", () => {
  assert.throws(() => calculateGlobalSellingPrice({ supplierProductCost: "12", internationalShipping: "0", exchangeRateToEgp: "0" }, { scope: "global" }), /INVALID_COST_INPUT/);
  assert.throws(() => calculateGlobalSellingPrice({ supplierProductCost: "12x", internationalShipping: "0", exchangeRateToEgp: "50" }, { scope: "global" }), /INVALID_DECIMAL/);
});

const SCALE = 100_000_000n;
const CENT = SCALE / 100n;

export type DecimalInput = string | number;

export type GlobalLandedCostInput = {
  supplierProductCost: DecimalInput;
  internationalShipping: DecimalInput;
  exchangeRateToEgp: DecimalInput;
  customsAndImportFeesEgp?: DecimalInput;
  paymentFeesEgp?: DecimalInput;
  localDeliveryCostEgp?: DecimalInput;
  otherCostsEgp?: DecimalInput;
};

export type GlobalPriceRule = {
  scope: "variant" | "product" | "supplier" | "category" | "provider" | "global";
  scopeId?: string | null;
  providerCode?: string | null;
  percentage?: DecimalInput;
  fixedProfitEgp?: DecimalInput;
  minimumProfitEgp?: DecimalInput;
  manualSellingPriceEgp?: DecimalInput | null;
  allowLoss?: boolean;
};

export type GlobalPricingContext = {
  variantId?: string | null;
  productId: string;
  supplierId: string;
  categoryId?: string | null;
  providerCode: string;
};

export type GlobalPriceResult = {
  landedCostEgp: string;
  sellingPriceEgp: string;
  expectedProfitEgp: string;
  ruleScope: GlobalPriceRule["scope"];
  lossApproved: boolean;
};

function scaled(value: DecimalInput | undefined, fallback = "0"): bigint {
  const raw = String(value ?? fallback).trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(raw)) throw new Error("INVALID_DECIMAL");
  const negative = raw.startsWith("-");
  const unsigned = negative ? raw.slice(1) : raw;
  const [whole, fraction = ""] = unsigned.split(".");
  const kept = fraction.slice(0, 8).padEnd(8, "0");
  let result = BigInt(whole) * SCALE + BigInt(kept || "0");
  if (fraction.length > 8 && Number(fraction[8]) >= 5) result += 1n;
  return negative ? -result : result;
}

function multiply(left: bigint, right: bigint) {
  const product = left * right;
  return product >= 0n ? (product + SCALE / 2n) / SCALE : (product - SCALE / 2n) / SCALE;
}

function divide(left: bigint, right: bigint) {
  if (right === 0n) throw new Error("DIVISION_BY_ZERO");
  const numerator = left * SCALE;
  return numerator >= 0n ? (numerator + right / 2n) / right : (numerator - right / 2n) / right;
}

function roundToCents(value: bigint) {
  return value >= 0n ? ((value + CENT / 2n) / CENT) * CENT : ((value - CENT / 2n) / CENT) * CENT;
}

function money(value: bigint) {
  const rounded = roundToCents(value);
  const negative = rounded < 0n;
  const absolute = negative ? -rounded : rounded;
  const whole = absolute / SCALE;
  const cents = (absolute % SCALE) / CENT;
  return `${negative ? "-" : ""}${whole}.${cents.toString().padStart(2, "0")}`;
}

const scopeRank: Record<GlobalPriceRule["scope"], number> = {
  global: 1,
  provider: 2,
  category: 3,
  supplier: 4,
  product: 5,
  variant: 6,
};

function matchesRule(rule: GlobalPriceRule, context: GlobalPricingContext) {
  switch (rule.scope) {
    case "variant": return Boolean(context.variantId && rule.scopeId === context.variantId);
    case "product": return rule.scopeId === context.productId;
    case "supplier": return rule.scopeId === context.supplierId;
    case "category": return Boolean(context.categoryId && rule.scopeId === context.categoryId);
    case "provider": return rule.providerCode === context.providerCode;
    case "global": return true;
  }
}

export function resolveGlobalPriceRule(rules: readonly GlobalPriceRule[], context: GlobalPricingContext) {
  return rules.filter((rule) => matchesRule(rule, context))
    .sort((left, right) => scopeRank[right.scope] - scopeRank[left.scope])[0] ?? null;
}

export function calculateGlobalSellingPrice(input: GlobalLandedCostInput, rule: GlobalPriceRule): GlobalPriceResult {
  const product = scaled(input.supplierProductCost);
  const shipping = scaled(input.internationalShipping);
  const fx = scaled(input.exchangeRateToEgp);
  if (product < 0n || shipping < 0n || fx <= 0n) throw new Error("INVALID_COST_INPUT");

  const foreignCostEgp = multiply(product + shipping, fx);
  const landed = foreignCostEgp
    + scaled(input.customsAndImportFeesEgp)
    + scaled(input.paymentFeesEgp)
    + scaled(input.localDeliveryCostEgp)
    + scaled(input.otherCostsEgp);
  if (landed < 0n) throw new Error("INVALID_LANDED_COST");

  const percentage = scaled(rule.percentage);
  const fixedProfit = scaled(rule.fixedProfitEgp);
  const minimumProfit = scaled(rule.minimumProfitEgp);
  if (percentage < 0n || fixedProfit < 0n || minimumProfit < 0n) throw new Error("INVALID_PRICE_RULE");

  let sale: bigint;
  if (rule.manualSellingPriceEgp !== null && rule.manualSellingPriceEgp !== undefined && String(rule.manualSellingPriceEgp).trim() !== "") {
    sale = scaled(rule.manualSellingPriceEgp);
  } else {
    const proportionalProfit = divide(multiply(landed, percentage), scaled("100"));
    const profit = [proportionalProfit + fixedProfit, minimumProfit].reduce((best, current) => current > best ? current : best, 0n);
    sale = landed + profit;
  }
  sale = roundToCents(sale);
  const expectedProfit = sale - landed;
  const lossApproved = Boolean(rule.allowLoss);
  if (sale <= 0n || (expectedProfit < 0n && !lossApproved)) throw new Error("SELLING_PRICE_BELOW_LANDED_COST");

  return {
    landedCostEgp: money(landed),
    sellingPriceEgp: money(sale),
    expectedProfitEgp: money(expectedProfit),
    ruleScope: rule.scope,
    lossApproved,
  };
}

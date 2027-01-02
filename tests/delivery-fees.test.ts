import test from "node:test";
import assert from "node:assert/strict";
import { calculateDeliveryFeeQuote, type DeliveryFeeSettings } from "../src/lib/delivery-fees";

const base: DeliveryFeeSettings = {
  shipping_enabled: true,
  default_delivery_fee: 30,
  free_shipping_enabled: false,
  free_shipping_minimum: 500,
  delivery_fee_mode: "single_per_order",
  shipping_paid_by: "customer",
  eta_days_min: 1,
  eta_days_max: 4,
  zones: [],
};

test("charges one general-zone fee for a multi-store checkout in single-order mode", () => {
  const quote = calculateDeliveryFeeQuote({
    settings: {
      ...base,
      zones: [
        { id: "zone-global", city: "القاهرة", vendor_id: null, fee: 15, min_order_amount: 0, free_shipping_minimum: null, eta_days_min: 1, eta_days_max: 2 },
        { id: "zone-a", city: "القاهرة", vendor_id: "store-a", fee: 40, min_order_amount: 0, free_shipping_minimum: null, eta_days_min: 1, eta_days_max: 2 },
        { id: "zone-b", city: "القاهرة", vendor_id: "store-b", fee: 50, min_order_amount: 0, free_shipping_minimum: null, eta_days_min: 2, eta_days_max: 3 },
      ],
    },
    city: "القاهرة",
    groups: [{ vendorId: "store-a", subtotal: 100 }, { vendorId: "store-b", subtotal: 100 }],
    orderSubtotal: 200,
  });
  assert.equal(quote.fee, 15);
  assert.equal(quote.minimumMet, true);
  assert.equal(quote.etaDaysMin, 1);
  assert.equal(quote.etaDaysMax, 2);
});

test("uses the order subtotal for free delivery in single-order mode", () => {
  const quote = calculateDeliveryFeeQuote({
    settings: { ...base, free_shipping_enabled: true, free_shipping_minimum: 500 },
    city: "Cairo",
    groups: [{ vendorId: "store-a", subtotal: 250 }, { vendorId: "store-b", subtotal: 250 }],
    orderSubtotal: 500,
  });
  assert.equal(quote.fee, 0);
});

test("reports the general-zone minimum against the combined order subtotal", () => {
  const quote = calculateDeliveryFeeQuote({
    settings: {
      ...base,
      zones: [{ id: "zone-global", city: "Cairo", vendor_id: null, fee: 15, min_order_amount: 250, free_shipping_minimum: null, eta_days_min: null, eta_days_max: null }],
    },
    city: "Cairo",
    groups: [{ vendorId: "store-a", subtotal: 100 }, { vendorId: "store-b", subtotal: 100 }],
    orderSubtotal: 200,
  });
  assert.equal(quote.minimumMet, false);
  assert.equal(quote.minimumOrderAmount, 250);
});

test("per-store mode keeps each store fee and applies per-store free delivery thresholds", () => {
  const quote = calculateDeliveryFeeQuote({
    settings: {
      ...base,
      delivery_fee_mode: "per_store",
      zones: [
        { id: "zone-a", city: "Cairo", vendor_id: "store-a", fee: 40, min_order_amount: 0, free_shipping_minimum: 200, eta_days_min: 1, eta_days_max: 2 },
        { id: "zone-b", city: "Cairo", vendor_id: "store-b", fee: 50, min_order_amount: 0, free_shipping_minimum: null, eta_days_min: 2, eta_days_max: 3 },
      ],
    },
    city: "Cairo",
    groups: [{ vendorId: "store-a", subtotal: 200 }, { vendorId: "store-b", subtotal: 100 }],
    orderSubtotal: 300,
  });

  test("deduplicates shipping charges for multiple groups belonging to one supplier", () => {
    const quote = calculateDeliveryFeeQuote({
      settings: {
        ...base,
        delivery_fee_mode: "per_store",
        zones: [
          { id: "zone-a", city: "Cairo", vendor_id: "store-a", fee: 50, min_order_amount: 0, free_shipping_minimum: null, eta_days_min: 1, eta_days_max: 3 },
        ],
      },
      city: "Cairo",
      groups: [
        { vendorId: "store-a", subtotal: 100 },
        { vendorId: "store-a", subtotal: 150 },
      ],
      orderSubtotal: 250,
    });
    assert.equal(quote.fee, 50);
  });
  assert.equal(quote.fee, 50);
  assert.equal(quote.etaDaysMin, 2);
  assert.equal(quote.etaDaysMax, 3);
});

test("does not charge the customer when delivery is paid by the platform or merchant", () => {
  for (const payer of ["platform", "merchant"] as const) {
    const quote = calculateDeliveryFeeQuote({
      settings: { ...base, shipping_paid_by: payer },
      city: "Cairo",
      groups: [{ vendorId: "store-a", subtotal: 100 }],
      orderSubtotal: 100,
    });
    assert.equal(quote.fee, 0);
  }
});

test("does not charge delivery when shipping is disabled", () => {
  const quote = calculateDeliveryFeeQuote({
    settings: { ...base, shipping_enabled: false },
    city: "Cairo",
    groups: [{ vendorId: "store-a", subtotal: 100 }],
    orderSubtotal: 100,
  });
  assert.equal(quote.fee, 0);
});

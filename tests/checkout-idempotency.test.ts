import assert from "node:assert/strict";
import test from "node:test";
import { createCheckoutOperationKey } from "../src/lib/checkout-idempotency";

const customerId = "customer-a";
const cartLines = [
  { cartId: "cart-b", cartItemId: "line-b", variantId: "option-b", quantity: 2, couponId: "coupon-b" },
  { cartId: "cart-a", cartItemId: "line-a", variantId: null, quantity: 1, couponId: null },
];

test("checkout key is stable across tab order and row ordering", () => {
  assert.equal(createCheckoutOperationKey(customerId, cartLines), createCheckoutOperationKey(customerId, [...cartLines].reverse()));
});

test("checkout key changes when the cart operation changes", () => {
  const first = createCheckoutOperationKey(customerId, cartLines);
  const changedQuantity = createCheckoutOperationKey(customerId, cartLines.map((line) => line.cartItemId === "line-a" ? { ...line, quantity: 2 } : line));
  const newCartLine = createCheckoutOperationKey(customerId, [...cartLines, { cartId: "cart-a", cartItemId: "new-line", variantId: null, quantity: 1, couponId: null }]);

  assert.notEqual(first, changedQuantity);
  assert.notEqual(first, newCartLine);
});

test("checkout key is scoped to the authenticated customer", () => {
  assert.notEqual(createCheckoutOperationKey("customer-a", cartLines), createCheckoutOperationKey("customer-b", cartLines));
});

import assert from "node:assert/strict";
import test from "node:test";
import { orderStatusAffectsBestSelling } from "../src/lib/best-selling-invalidation";

test("best-selling cache changes when entering or leaving delivered", () => {
  assert.equal(orderStatusAffectsBestSelling("pending", "delivered"), true);
  assert.equal(orderStatusAffectsBestSelling("delivered", "accepted"), true);
  assert.equal(orderStatusAffectsBestSelling("delivered", "pending"), true);
  assert.equal(orderStatusAffectsBestSelling("delivered", "cancelled"), true);
  assert.equal(orderStatusAffectsBestSelling("delivered", "refunded"), true);
});

test("best-selling cache changes for cancelled and refunded transitions", () => {
  assert.equal(orderStatusAffectsBestSelling("pending", "cancelled"), true);
  assert.equal(orderStatusAffectsBestSelling("cancelled", "delivered"), true);
  assert.equal(orderStatusAffectsBestSelling("pending", "refunded"), true);
  assert.equal(orderStatusAffectsBestSelling("preparing", "accepted"), false);
});

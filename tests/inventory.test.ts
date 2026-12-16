import test from "node:test";
import assert from "node:assert/strict";
import { canPurchaseProduct } from "../src/lib/inventory";

test("tracked products require stock while made-to-order and untracked products do not", () => {
  assert.equal(canPurchaseProduct("tracked", true, false), false);
  assert.equal(canPurchaseProduct("tracked", true, true), true);
  assert.equal(canPurchaseProduct("made_to_order", true, false), true);
  assert.equal(canPurchaseProduct("untracked", true, false), true);
});

test("a merchant-disabled product cannot be purchased in any inventory mode", () => {
  for (const mode of ["tracked", "made_to_order", "untracked"] as const) {
    assert.equal(canPurchaseProduct(mode, false, true), false);
    assert.equal(canPurchaseProduct(mode, false, false), false);
  }
});

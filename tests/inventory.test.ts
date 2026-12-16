import test from "node:test";
import assert from "node:assert/strict";
import { canPurchaseProduct, isMissingInventoryModeColumn } from "../src/lib/inventory";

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

test("only missing inventory_mode schema errors trigger the legacy-schema fallback", () => {
  assert.equal(isMissingInventoryModeColumn({ code: "42703", message: 'column vendors.inventory_mode does not exist' }), true);
  assert.equal(isMissingInventoryModeColumn({ code: "PGRST204", message: "Could not find the inventory_mode column in the schema cache" }), true);
  assert.equal(isMissingInventoryModeColumn({ code: "42501", message: "permission denied" }), false);
  assert.equal(isMissingInventoryModeColumn({ code: "42703", message: "column vendors.status does not exist" }), false);
});

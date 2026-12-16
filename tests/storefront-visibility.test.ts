import assert from "node:assert/strict";
import test from "node:test";
import { isPublicVendorStatus, vendorAcceptsOrders } from "../src/lib/storefront-visibility";

test("approved stores stay publicly visible while closed stores cannot accept orders", () => {
  assert.equal(isPublicVendorStatus("approved"), true);
  assert.equal(vendorAcceptsOrders("approved", false), false);
  assert.equal(vendorAcceptsOrders("approved", true), true);
});

test("stores awaiting approval or rejected remain hidden and cannot accept orders", () => {
  for (const status of ["pending", "rejected", "archived"]) {
    assert.equal(isPublicVendorStatus(status), false);
    assert.equal(vendorAcceptsOrders(status, true), false);
  }
});

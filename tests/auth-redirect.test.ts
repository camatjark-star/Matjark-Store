import assert from "node:assert/strict";
import { test } from "node:test";
import { safeAuthDestination } from "../src/lib/auth-redirect";

test("keeps safe app-relative authentication destinations", () => {
  assert.equal(safeAuthDestination("/account/orders?tab=open", "/account"), "/account/orders?tab=open");
});

test("rejects external and malformed authentication destinations", () => {
  for (const value of ["https://example.com", "//example.com", "/\\example.com", null]) {
    assert.equal(safeAuthDestination(value, "/account"), "/account");
  }
});

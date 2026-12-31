import assert from "node:assert/strict";
import test from "node:test";
import { cartSourceKey, getCartSourceIdentity } from "../src/lib/catalog-purchase";

test("merchant products keep their vendor cart identity", () => {
  const identity = getCartSourceIdentity({ catalog_scope: "local", vendor_id: "vendor-1", local_store_id: null });
  assert.deepEqual(identity, { kind: "merchant", vendorId: "vendor-1" });
  assert.equal(identity && cartSourceKey(identity), "merchant:vendor-1");
});

test("platform local products use their local category store identity", () => {
  const identity = getCartSourceIdentity({ catalog_scope: "local", vendor_id: null, local_store_id: "local-store-1" });
  assert.deepEqual(identity, { kind: "platform_local", localStoreId: "local-store-1" });
  assert.equal(identity && cartSourceKey(identity), "platform-local:local-store-1");
});

test("global products keep the global cart identity", () => {
  const identity = getCartSourceIdentity({ catalog_scope: "global", vendor_id: null, local_store_id: null });
  assert.deepEqual(identity, { kind: "global" });
  assert.equal(identity && cartSourceKey(identity), "global");
});

test("invalid ownership combinations cannot enter a cart", () => {
  assert.equal(getCartSourceIdentity({ catalog_scope: "local", vendor_id: null, local_store_id: null }), null);
  assert.equal(getCartSourceIdentity({ catalog_scope: "local", vendor_id: "vendor-1", local_store_id: "local-store-1" }), null);
  assert.equal(getCartSourceIdentity({ catalog_scope: "global", vendor_id: "vendor-1", local_store_id: null }), null);
});

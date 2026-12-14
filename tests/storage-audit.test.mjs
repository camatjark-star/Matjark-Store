import test from "node:test";
import assert from "node:assert/strict";
import { CLEANABLE_IMAGE_BUCKETS, PROTECTED_BUCKETS, collectStorageReferences, duplicateGroups, isSafeOrphanCandidate } from "../scripts/storage-audit-core.mjs";

const localUrl = "http://127.0.0.1:56421";

test("tracks public, signed, nested, and raw legacy Storage paths", () => {
  const refs = collectStorageReferences({
    desktop: `${localUrl}/storage/v1/object/public/store-media/admin/banners/a.webp`,
    mobile: `${localUrl}/storage/v1/object/sign/store-media/admin/banners/b.webp?token=x`,
    legacy: ["vendor-id/logo.webp"],
  }, localUrl, "store-media");
  assert.deepEqual([...refs].sort(), ["store-media/admin/banners/a.webp", "store-media/admin/banners/b.webp", "store-media/vendor-id/logo.webp"].sort());
});

test("does not treat third-party URLs as project Storage references", () => {
  const refs = collectStorageReferences("https://cdn.example.test/image.webp", localUrl, "store-media");
  assert.equal(refs.size, 0);
});

test("only old unreferenced images in the approved public buckets qualify for preview cleanup", () => {
  const old = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000).toISOString();
  const object = { bucket: "product-media", name: "vendor/p.webp", id: "object-id", created_at: old, metadata: { mimetype: "image/webp" } };
  assert.equal(isSafeOrphanCandidate(object, new Set()), true);
  assert.equal(isSafeOrphanCandidate(object, new Set(["product-media/vendor/p.webp"])), false);
  assert.equal(isSafeOrphanCandidate({ ...object, bucket: "vendor-documents" }, new Set()), false);
  assert.equal(isSafeOrphanCandidate({ ...object, created_at: new Date().toISOString() }, new Set()), false);
  assert.equal(isSafeOrphanCandidate({ ...object, metadata: { mimetype: "application/pdf" } }, new Set()), false);
  assert.deepEqual([...CLEANABLE_IMAGE_BUCKETS], ["store-media", "product-media"]);
  assert.equal(PROTECTED_BUCKETS.has("payment-receipts"), true);
  assert.equal(PROTECTED_BUCKETS.has("used-listings"), true);
});

test("duplicate groups require matching content hashes and retain reference status", () => {
  const groups = duplicateGroups([
    { bucket: "store-media", name: "a.webp", sha256: "same", referenced: true, bytes: 12 },
    { bucket: "product-media", name: "b.webp", sha256: "same", referenced: false, bytes: 12 },
    { bucket: "product-media", name: "c.webp", sha256: "other", referenced: false, bytes: 14 },
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].files.length, 2);
  assert.equal(groups[0].files[0].referenced, true);
});

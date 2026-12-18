import assert from "node:assert/strict";
import test from "node:test";
import { isValidStorePhone, normalizeStorePhone } from "../src/lib/phone";

test("normalizes international store numbers with right-to-left marks", () => {
  const phone = normalizeStorePhone("\u200f+201038802087\u200f");
  assert.equal(phone, "+201038802087");
  assert.equal(isValidStorePhone(phone), true);
});

test("normalizes Arabic digits and common Unicode separators", () => {
  const phone = normalizeStorePhone("٠١٠ ٣٨٨٠ ٢٠٨٧");
  assert.equal(phone, "010 3880 2087");
  assert.equal(isValidStorePhone(phone), true);
});

test("rejects phone values containing letters", () => {
  assert.equal(isValidStorePhone("+20ABC123456"), false);
});

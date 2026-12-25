import assert from "node:assert/strict";
import test from "node:test";
import { isValidContactPhone, isValidStorePhone, normalizeContactPhone, normalizeStorePhone } from "../src/lib/phone";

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

test("normalizes Arabic contact numbers to a compact international-safe value", () => {
  const phone = normalizeContactPhone("‏+٢٠١٠ (٣٨٨٠)-٢٠٨٧‏");
  assert.equal(phone, "+201038802087");
  assert.equal(isValidContactPhone(phone), true);
});

test("rejects invalid contact numbers and accepts 7 to 15 digits", () => {
  assert.equal(isValidContactPhone("0123ABC456"), false);
  assert.equal(isValidContactPhone("123456"), false);
  assert.equal(isValidContactPhone("+201038802087"), true);
  assert.equal(isValidContactPhone("1234567890123456"), false);
});

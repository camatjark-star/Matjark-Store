import { test } from "node:test";
import assert from "node:assert/strict";
import { ar } from "@/i18n/locales/ar";
import { en } from "@/i18n/locales/en";
import { directionFor, formatCurrency, formatDate, formatNumber, plural, resolveLocale, t } from "@/i18n";
import { statusLabel, paymentMethodLabel, roleLabel } from "@/lib/localization";

function leafPaths(value: unknown, prefix = ""): string[] {
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof child === "string" ? [path] : leafPaths(child, path);
  });
}

test("Arabic and prepared English catalogs have matching translation keys", () => {
  assert.deepEqual(leafPaths(ar).sort(), leafPaths(en).sort());
});

test("translator resolves variables, plurals, fallback, and supported locale direction", () => {
  assert.equal(t("currency.exchangeRate", { locale: "ar" }), "سعر الصرف مقابل الجنيه المصري");
  assert.equal(t("currency.exchangeRate", { locale: "en" }), "Exchange rate against EGP");
  assert.equal(t("common.saveFailed", { locale: "en" }), "Could not save changes. Try again.");
  assert.equal(plural("common.items", 1, { locale: "en" }), "One item");
  assert.equal(plural("common.items", 4, { locale: "en" }), "4 items");
  assert.equal(resolveLocale("invalid"), "ar");
  assert.equal(directionFor("ar"), "rtl");
  assert.equal(directionFor("en"), "ltr");
  assert.notEqual(t("currency.missingKey"), "currency.missingKey");
});

test("shared number, date, currency, and canonical status formatters are localized", () => {
  assert.match(formatCurrency(100, "EGP", { locale: "ar" }), /EGP|ج\.م|م\.ج/);
  assert.equal(formatNumber(1234.5, { locale: "en" }), "1,234.5");
  assert.ok(formatDate("2026-12-10T10:00:00Z", { locale: "ar" }).length > 0);
  assert.equal(statusLabel("pending"), "بانتظار التأكيد");
  assert.equal(statusLabel("out_for_delivery"), "خرج للتوصيل");
  assert.equal(paymentMethodLabel("bank_transfer"), "تحويل بنكي");
  assert.equal(roleLabel("vendor"), "تاجر");
});

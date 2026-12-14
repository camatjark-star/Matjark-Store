import { test } from "node:test";
import assert from "node:assert/strict";
import { ar } from "@/i18n/locales/ar";
import { en } from "@/i18n/locales/en";
import { directionFor, formatCurrency, formatDate, formatNumber, plural, resolveLocale, t } from "@/i18n";
import { statusLabel, paymentStatusLabel, paymentMethodLabel, roleLabel } from "@/lib/localization";
import { assertSingleCurrency, convertCurrencyAmount } from "@/i18n/currency";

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
  assert.equal(paymentStatusLabel("pending"), "بانتظار تأكيد الدفع");
  assert.equal(paymentStatusLabel("unexpected_status"), "حالة دفع غير معروفة");
  assert.equal(paymentStatusLabel("paid", "en"), "Payment confirmed");
  assert.equal(statusLabel("out_for_delivery"), "خرج للتوصيل");
  assert.equal(statusLabel("rejected"), "مرفوض");
  assert.equal(statusLabel("delivery_failed"), "فشل التسليم");
  assert.equal(statusLabel("unexpected_status"), "حالة غير معروفة");
  assert.equal(t("appearance.system"), "حسب الجهاز");
  assert.equal(paymentMethodLabel("bank_transfer"), "تحويل بنكي");
  assert.equal(paymentMethodLabel("other"), "طريقة دفع أخرى");
  assert.equal(roleLabel("vendor"), "تاجر");
  assert.equal(roleLabel("unexpected_role"), "مستخدم");
});

test("currency conversion requires valid rates, rounds to destination precision, and blocks mixed totals", () => {
  assert.equal(convertCurrencyAmount(10, { code: "USD", rateToBase: 50.25, decimalPlaces: 2, symbol: "$" }, { code: "EGP", rateToBase: 1, decimalPlaces: 2, symbol: "ج.م" }), 502.5);
  assert.equal(convertCurrencyAmount(125.25, { code: "EGP", rateToBase: 1, decimalPlaces: 2, symbol: "ج.م" }, { code: "USD", rateToBase: 50, decimalPlaces: 2, symbol: "$" }), 2.51);
  assert.equal(assertSingleCurrency(["EGP", "egp"]), "EGP");
  assert.throws(() => assertSingleCurrency(["EGP", "USD"]), /explicit conversion/);
  assert.throws(() => convertCurrencyAmount(1, { code: "USD", rateToBase: 0, decimalPlaces: 2, symbol: "$" }, { code: "EGP", rateToBase: 1, decimalPlaces: 2, symbol: "ج.م" }), RangeError);
});

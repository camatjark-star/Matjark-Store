import { formatCurrency } from "@/i18n";

export type CurrencyRate = { code: string; rateToBase: number; decimalPlaces: number; symbol: string };

export function convertCurrencyAmount(amount: number, from: CurrencyRate, to: CurrencyRate) {
  if (!Number.isFinite(amount) || !Number.isFinite(from.rateToBase) || from.rateToBase <= 0 || !Number.isFinite(to.rateToBase) || to.rateToBase <= 0) {
    throw new RangeError("A positive exchange rate and finite amount are required.");
  }
  const valueInBase = amount * from.rateToBase;
  const converted = valueInBase / to.rateToBase;
  const factor = 10 ** to.decimalPlaces;
  return Math.round((converted + Number.EPSILON) * factor) / factor;
}

export function assertSingleCurrency(currencies: readonly string[]) {
  const normalized = new Set(currencies.map((code) => code.toUpperCase()));
  if (normalized.size > 1) throw new RangeError("Amounts in different currencies require an explicit conversion.");
  return normalized.values().next().value ?? "EGP";
}

export function formatMoney(amount: number, currency: string, locale: "ar" | "en" = "ar") {
  return formatCurrency(amount, currency, { locale });
}

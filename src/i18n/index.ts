import ar from "./locales/ar";
import en from "./locales/en";
import { DEFAULT_LOCALE, ENABLED_LOCALES, directionFor, intlLocale, resolveLocale, type Locale } from "./config";

const catalogs = { ar, en } as const;
type Catalog = typeof ar;
type Join<K extends string, P extends string> = `${K}.${P}`;
type LeafPaths<T> = { [K in keyof T & string]: T[K] extends string ? K : T[K] extends Record<string, unknown> ? Join<K, LeafPaths<T[K]>> : never }[keyof T & string];
export type TranslationKey = LeafPaths<Catalog>;
export type TranslationValues = Record<string, string | number>;

const missingKeys = new Set<string>();

function readMessage(catalog: unknown, key: string): string | null {
  let node: unknown = catalog;
  for (const segment of key.split(".")) {
    if (!node || typeof node !== "object" || !(segment in node)) return null;
    node = (node as Record<string, unknown>)[segment];
  }
  return typeof node === "string" ? node : null;
}

function interpolate(message: string, values?: TranslationValues) {
  if (!values) return message;
  return message.replace(/\{([A-Za-z0-9_]+)\}/g, (placeholder, name: string) => String(values[name] ?? placeholder));
}

export function t(key: TranslationKey | string, options: { locale?: string | null; values?: TranslationValues } = {}): string {
  const locale = resolveLocale(options.locale);
  const message = readMessage(catalogs[locale], key) ?? readMessage(ar, key);
  if (message !== null) return interpolate(message, options.values);

  if (process.env.NODE_ENV !== "production" && !missingKeys.has(key)) {
    missingKeys.add(key);
    console.warn(`[i18n] Missing translation "${key}"; using the Arabic fallback.`);
  }
  return interpolate(ar.common.unavailable, options.values);
}

export function plural(key: TranslationKey | string, count: number, options: { locale?: string | null; values?: TranslationValues } = {}): string {
  const locale = resolveLocale(options.locale);
  const category = new Intl.PluralRules(intlLocale(locale)).select(count);
  const candidate = `${key}.${category}`;
  const message = readMessage(catalogs[locale], candidate) ?? readMessage(ar, candidate) ?? readMessage(catalogs[locale], `${key}.other`) ?? readMessage(ar, `${key}.other`);
  if (!message) return t(key, { ...options, values: { ...options.values, count } });
  return interpolate(message, { ...options.values, count });
}

export function formatNumber(value: number, options: { locale?: string | null; maximumFractionDigits?: number } = {}) {
  const locale = resolveLocale(options.locale);
  return new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: options.maximumFractionDigits ?? 2 }).format(value);
}

export function formatCurrency(value: number, currency = "EGP", options: { locale?: string | null; minimumFractionDigits?: number; maximumFractionDigits?: number } = {}) {
  const locale = resolveLocale(options.locale);
  const code = /^[A-Z]{3}$/.test(currency) ? currency : "EGP";
  try {
    return new Intl.NumberFormat(intlLocale(locale), { style: "currency", currency: code, minimumFractionDigits: options.minimumFractionDigits, maximumFractionDigits: options.maximumFractionDigits }).format(value);
  } catch {
    return `${formatNumber(value, { locale })} ${code}`;
  }
}

export function formatDate(value: Date | string | number, options: { locale?: string | null; dateStyle?: Intl.DateTimeFormatOptions["dateStyle"]; timeStyle?: Intl.DateTimeFormatOptions["timeStyle"] } = {}) {
  const locale = resolveLocale(options.locale);
  return new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: options.dateStyle ?? "medium", timeStyle: options.timeStyle }).format(new Date(value));
}

export { DEFAULT_LOCALE, ENABLED_LOCALES, directionFor, intlLocale, resolveLocale };
export type { Locale };

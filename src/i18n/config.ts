export const DEFAULT_LOCALE = "ar" as const;

/** English messages are prepared in the catalog but remain disabled in the interface. */
export const SUPPORTED_LOCALES = ["ar", "en"] as const;
export const ENABLED_LOCALES = ["ar"] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];
export type Direction = "rtl" | "ltr";

export function isLocale(value: string): value is Locale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

export function resolveLocale(value?: string | null): Locale {
  if (value && isLocale(value)) return value;
  return DEFAULT_LOCALE;
}

export function directionFor(locale: Locale): Direction {
  return locale === "ar" ? "rtl" : "ltr";
}

export function intlLocale(locale: Locale): string {
  return locale === "ar" ? "ar-EG" : "en-US";
}

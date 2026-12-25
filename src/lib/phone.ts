const storePhonePattern = /^[+0-9()\-\s]{6,30}$/;

export function normalizeStorePhone(value: string) {
  return value.normalize("NFKC")
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\u200b]/g, "")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[\u00a0\u2007\u202f]/g, " ")
    .trim();
}

export function isValidStorePhone(value: string) {
  return storePhonePattern.test(normalizeStorePhone(value));
}

export function normalizeContactPhone(value: string) {
  return normalizeStorePhone(value).replace(/[()\s-]/g, "");
}

export function isValidContactPhone(value: string) {
  return /^\+?[0-9]{7,15}$/.test(normalizeContactPhone(value));
}

export function normalizeBannerTarget(value: string, appUrl: string): string | null | undefined {
  if (!value) return null;
  if (/[\u0000-\u001f]/.test(value)) return undefined;

  let base: URL;
  try {
    base = new URL(appUrl);
  } catch {
    return undefined;
  }

  let target: URL;
  try {
    if (value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")) target = new URL(value, base);
    else target = new URL(value);
  } catch {
    return undefined;
  }

  if (target.origin !== base.origin || target.username || target.password) return undefined;
  return `${target.pathname}${target.search}${target.hash}`;
}

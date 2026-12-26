export function safeAuthDestination(value: string | null, fallback: string) {
  const customerOnlyPath = value && !["/admin", "/merchant", "/driver"].some((prefix) => value === prefix || value.startsWith(`${prefix}/`));
  return value && customerOnlyPath && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")
    ? value
    : fallback;
}

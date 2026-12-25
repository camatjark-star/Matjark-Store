type ErrorLike = {
  name?: unknown;
  code?: unknown;
  message?: unknown;
};

/** Return useful diagnostics without logging URLs, API keys, or session tokens. */
export function getSafeErrorDetails(error: unknown) {
  const details = error && typeof error === "object" ? error as ErrorLike : null;
  const rawName = details?.name;
  const rawCode = details?.code;
  const rawMessage = details?.message;
  const fallbackMessage = error instanceof Error
    ? error.message
    : typeof error === "string"
      ? error
      : String(error);
  const message = (typeof rawMessage === "string" ? rawMessage : fallbackMessage)
    .replace(/https?:\/\/[^\s"'<>]+/gi, "[redacted-url]")
    .replace(/\bsb_(?:publishable|secret)_[A-Za-z0-9_-]+\b/g, "[redacted-key]")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[redacted-token]")
    .slice(0, 160);
  const errorNameFromMessage = message.match(/^([A-Za-z][A-Za-z0-9]*Error):/)?.[1];

  return {
    errorName: typeof rawName === "string" && rawName
      ? rawName
      : error instanceof Error
        ? error.name
        : errorNameFromMessage ?? "UnknownError",
    errorCode: typeof rawCode === "string" || typeof rawCode === "number" ? String(rawCode) : null,
    errorMessage: message === "[object Object]" ? null : message,
  };
}

export function isInvalidRefreshTokenError(error: unknown) {
  if (!error || typeof error !== "object" || !("message" in error)) return false;
  return typeof error.message === "string" && /invalid refresh token/i.test(error.message);
}

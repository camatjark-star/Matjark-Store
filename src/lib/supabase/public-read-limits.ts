import "server-only";

/** Upper bound for non-mutating public reads used to render storefront chrome. */
export const PUBLIC_SUPABASE_READ_TIMEOUT_MS = 5_000;

/** Prevent repeated public reads from hammering Supabase while an endpoint is failing. */
export const PUBLIC_SUPABASE_FAILURE_COOLDOWN_MS = 30_000;

const retryAfterByRead = new Map<string, number>();

export type PublicReadResult<T> =
  | { ok: true; value: T }
  | { ok: false; error?: unknown; shouldLog: boolean };

/**
 * A short process-local circuit breaker for public reads. It stores no response
 * data or user state, and never shares an authenticated request between users.
 */
function isTransientPublicReadError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { name?: unknown; message?: unknown; status?: unknown; code?: unknown };
  const name = typeof candidate.name === "string" ? candidate.name : "";
  const message = typeof candidate.message === "string" ? candidate.message : "";
  const status = typeof candidate.status === "number" ? candidate.status : Number(candidate.status);
  const code = typeof candidate.code === "string" ? candidate.code : "";
  if (["42501", "PGRST301", "PGRST204", "PGRST202"].includes(code)) return false;
  return name === "TimeoutError" || name === "AbortError" || /timeout|timed out|aborted|fetch failed|connection closed/i.test(message)
    || status === 408 || status === 429 || (status >= 500 && status <= 599) || /^(522|524|5[0-9]{2})$/.test(code);
}

export async function runPublicSupabaseRead<T>(
  key: string,
  read: () => Promise<T>,
): Promise<PublicReadResult<T>> {
  const retryAfter = retryAfterByRead.get(key) ?? 0;
  if (Date.now() < retryAfter) return { ok: false, shouldLog: false };

  try {
    const value = await read();
    retryAfterByRead.delete(key);
    return { ok: true, value };
  } catch (error) {
    if (isTransientPublicReadError(error)) retryAfterByRead.set(key, Date.now() + PUBLIC_SUPABASE_FAILURE_COOLDOWN_MS);
    return { ok: false, error, shouldLog: true };
  }
}

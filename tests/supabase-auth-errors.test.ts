import assert from "node:assert/strict";
import test from "node:test";
import { isInvalidRefreshTokenError, shouldDiscardSupabaseSession } from "../src/lib/supabase/auth-errors";

test("recognizes an already-used Supabase refresh token", () => {
  assert.equal(isInvalidRefreshTokenError(new Error("Invalid Refresh Token: Already Used")), true);
  assert.equal(isInvalidRefreshTokenError({ message: "Invalid Refresh Token" }), true);
});

test("does not classify unrelated authentication failures as refresh-token reuse", () => {
  assert.equal(isInvalidRefreshTokenError(new Error("Invalid login credentials")), false);
  assert.equal(isInvalidRefreshTokenError(null), false);
});

function sessionCookie(expiresAt: number) {
  const accessToken = `header.${Buffer.from(JSON.stringify({ exp: expiresAt })).toString("base64url")}.signature`;
  return `base64-${Buffer.from(JSON.stringify({ access_token: accessToken, expires_at: expiresAt })).toString("base64url")}`;
}

test("keeps a valid Supabase session cookie without touching browser storage", () => {
  assert.equal(shouldDiscardSupabaseSession(sessionCookie(2_000), 1_000_000), false);
});

test("discards malformed or near-expiry Supabase session cookies before token refresh", () => {
  assert.equal(shouldDiscardSupabaseSession(sessionCookie(1_000), 1_000_000), true);
  assert.equal(shouldDiscardSupabaseSession("base64-not-valid-json"), true);
});

import assert from "node:assert/strict";
import test from "node:test";
import { isInvalidRefreshTokenError } from "../src/lib/supabase/auth-errors";

test("recognizes an already-used Supabase refresh token", () => {
  assert.equal(isInvalidRefreshTokenError(new Error("Invalid Refresh Token: Already Used")), true);
  assert.equal(isInvalidRefreshTokenError({ message: "Invalid Refresh Token" }), true);
});

test("does not classify unrelated authentication failures as refresh-token reuse", () => {
  assert.equal(isInvalidRefreshTokenError(new Error("Invalid login credentials")), false);
  assert.equal(isInvalidRefreshTokenError(null), false);
});

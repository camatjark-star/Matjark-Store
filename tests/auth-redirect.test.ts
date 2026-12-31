import assert from "node:assert/strict";
import { test } from "node:test";
import { appOrigins, appRoutes, CUSTOMER_APP_PRODUCTION_ORIGIN } from "../src/lib/app-origins";
import { createAuthCallbackUrl, createAuthFailureUrl, resolveAuthCallbackOrigin, safeAuthDestination } from "../src/lib/auth-redirect";
import { classifyGoogleOAuthExchangeError, getGoogleOAuthFailureMessage, getGoogleOAuthProviderFailure } from "../src/lib/oauth-callback";
import { supabaseCookieOptions } from "../src/lib/supabase/cookie-options";

test("keeps safe app-relative authentication destinations", () => {
  assert.equal(safeAuthDestination("/account/orders?tab=open", "/account"), "/account/orders?tab=open");
});

test("rejects external and malformed authentication destinations", () => {
  for (const value of ["https://example.com", "//example.com", "/\\example.com", "/%2f%2fexample.com", "/%2fadmin", "/admin", "/merchant/orders", "/driver", null]) {
    assert.equal(safeAuthDestination(value, "/store"), "/store");
  }
});

test("builds OAuth callbacks on the customer origin and keeps local destinations", () => {
  assert.equal(
    createAuthCallbackUrl("/account/orders?tab=open", "https://matjark.store"),
    "https://matjark.store/auth/callback?next=%2Faccount%2Forders%3Ftab%3Dopen",
  );
});

test("preserves a safe return destination when OAuth fails", () => {
  assert.equal(
    createAuthFailureUrl("/account/orders?tab=open", "https://matjark.store"),
    "https://matjark.store/login?auth=google_failed&next=%2Faccount%2Forders%3Ftab%3Dopen",
  );
});

test("attaches a safe internal OAuth failure reason without losing the return path", () => {
  assert.equal(
    createAuthFailureUrl("/account/orders?tab=open", "https://matjark.store", "GOOGLE_OAUTH_PKCE_VERIFIER_MISSING"),
    "https://matjark.store/login?auth=google_failed&reason=GOOGLE_OAUTH_PKCE_VERIFIER_MISSING&next=%2Faccount%2Forders%3Ftab%3Dopen",
  );
});

test("classifies provider denial, missing code, invalid exchange, and missing PKCE verifier", () => {
  assert.equal(getGoogleOAuthProviderFailure(new URLSearchParams("error=access_denied")), "GOOGLE_OAUTH_ACCESS_DENIED");
  assert.equal(getGoogleOAuthProviderFailure(new URLSearchParams("code=valid-code")), null);
  assert.equal(getGoogleOAuthProviderFailure(new URLSearchParams("state=returned")), "GOOGLE_OAUTH_CALLBACK_MISSING_CODE");
  assert.equal(classifyGoogleOAuthExchangeError({ code: "bad_code_verifier", message: "rejected" }), "GOOGLE_OAUTH_PKCE_VERIFIER_MISSING");
  assert.equal(classifyGoogleOAuthExchangeError({ code: "invalid_grant", message: "expired" }), "GOOGLE_OAUTH_CODE_EXCHANGE_FAILED");
});

test("OAuth failure messages explain cancellation and retry conditions", () => {
  assert.match(getGoogleOAuthFailureMessage("GOOGLE_OAUTH_ACCESS_DENIED"), /ألغيت موافقة Google/);
  assert.match(getGoogleOAuthFailureMessage("GOOGLE_OAUTH_SESSION_PERSISTENCE_FAILED"), /تعذر حفظ جلسة الدخول/);
});


test("keeps password recovery failures on the recovery page", () => {
  assert.equal(
    createAuthFailureUrl(appRoutes.updatePassword, "https://matjark.store"),
    "https://matjark.store/reset-password?auth=recovery_failed",
  );
});

test("preserves a storefront destination on a local OAuth callback", () => {
  assert.equal(
    safeAuthDestination(
      "/global-products/Black-Shoes-With-Pointed-Toe-For-Men-a729eea618",
      "/store",
      "http://localhost:3001",
    ),
    "/global-products/Black-Shoes-With-Pointed-Toe-For-Men-a729eea618",
  );
});

test("uses the configured customer origin and one callback route", () => {
  assert.equal(new URL(createAuthCallbackUrl("/store")).origin, appOrigins.customer);
  assert.equal(new URL(createAuthCallbackUrl("/store")).pathname, appRoutes.authCallback);
});

test("never uses a local or untrusted origin for a production OAuth callback", () => {
  assert.equal(
    resolveAuthCallbackOrigin(true, { hostname: "localhost", origin: "http://localhost:3000" }, "https://untrusted.example"),
    CUSTOMER_APP_PRODUCTION_ORIGIN,
  );
  assert.equal(CUSTOMER_APP_PRODUCTION_ORIGIN, "https://matjark.store");
});

test("uses a local callback only in development", () => {
  assert.equal(
    resolveAuthCallbackOrigin(false, { hostname: "localhost", origin: "http://localhost:3000" }),
    "http://localhost:3000",
  );
});

test("keeps Supabase cookies host-only and compatible with the browser client", () => {
  assert.equal("domain" in supabaseCookieOptions, false);
  assert.equal(supabaseCookieOptions.path, "/");
  assert.equal(supabaseCookieOptions.sameSite, "lax");
  assert.equal(supabaseCookieOptions.httpOnly, false);
  assert.equal(supabaseCookieOptions.secure, process.env.NODE_ENV === "production");
});

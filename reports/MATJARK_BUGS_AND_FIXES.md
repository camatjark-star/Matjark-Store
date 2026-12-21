# Matjark Bugs and Fixes

**Audit date:** 2026-12-21

## Confirmed issues and changes

| Issue | Root cause | Change | Verification |
| --- | --- | --- | --- |
| No full-screen product viewer | Gallery only switched the inline image | Added an accessible fullscreen viewer with image navigation, loading/failure states, zoom, keyboard controls, touch swipe/pinch, scroll lock, focus trap/restore, RTL controls, and safe-area spacing | TypeScript/ESLint; browser test added but not run |
| Wrong secondary-image fallback | Non-direct image thumbnail reused the current image URL/index | Thumbnail endpoints now use the photo's own index | Browser E2E assertion added; not run without local Supabase |
| Duplicate add-to-cart requests from rapid activation | No synchronous in-flight guard; session was fetched locally and then `getUser()` made another Auth request | Added a ref guard and removed the second Auth lookup; writes still carry the session JWT and remain constrained by RLS/database triggers | TypeScript/unit suite; backend RLS was not runtime-tested |
| Chrome DevTools request reached catch-all routing | No exact route handler for the discovery file | Added a static empty JSON Route Handler | Direct Route Handler unit test passed |
| Lint inspected preserved build output | ESLint global ignores omitted the existing audit dist directory | Added `.next-final-audit-*/**` to ESLint ignores; artifacts were preserved | Full ESLint passed after correction |

## Existing work reviewed, not repeated

- Product related/suggested items already use bounded queries, parallel execution, product exclusion, and de-duplication under Suspense.
- Delivery fee mode code already represents one per-order fee by default and an admin-controlled per-store option. Its SQL migration and integration test remain pending runtime application/execution.
- Notification list and unread-count requests are two distinct queries in one component and run in parallel. Code review did not establish duplicate component mounts on dashboard routes, so they were not merged or cached across users.

## Unresolved items

- No server idempotency token is enforced by the order RPC. Do not treat a client-side guard as a complete replay guarantee.
- The order/permission/Storage paths need real isolated Supabase tests.
- The product viewer and changed delivery flow need browser verification at mobile and desktop sizes.
- Performance changes need comparable cold/warm measurements before any speed claim.

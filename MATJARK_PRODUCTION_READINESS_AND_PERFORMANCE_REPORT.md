# MATJARK – Production Readiness and Performance Report

## 1. Executive status

**Readiness decision: not yet production-ready for a full release claim.**

Code validation and unit tests pass, but:

- Browser Realtime integration was not run because local Supabase/Docker is unavailable.
- Production Build is blocked by sandbox junction restrictions.
- Vercel production and Supabase production exports were not available inside the validation environment.
- Before/After performance numbers cannot be claimed.

No RLS, Publication, or database migration was applied.

## Single-price purchase fix

Single-price products now do not require a price-option selection. A variant is selected automatically only when exactly one active variant exists. Products with no active variants are treated as normal single-price products for cart insertion.

A staged migration [supabase/migrations/0095_single_price_cart_variant_compatibility.sql](supabase/migrations/0095_single_price_cart_variant_compatibility.sql) replaces the cart inventory guard to ignore stale inactive variant rows. It was not applied. It requires staged database testing before deployment.

## 2. Best-selling cache state

The cache stores only ranked product IDs for 60 seconds. It is not used for prices or stock.

### Invalidation paths

| Path | Trigger | Next cache invalidation |
|---|---|---|
| Merchant order status action | `updateMerchantOrderStatus` | Tag invalidation added after successful RPC |
| Admin order status action | `setAdminOrderStatus` | Tag invalidation added after successful RPC |
| Merchant payment/status payment review | Payment RPC | Not directly tested; status is not handled by Next Server Actions |
| Payment webhook | `apply_payment_webhook` | No Next cache tag invalidation in code |
| Payment webhook retry | `claim_payment_webhook_retries` / retry worker | No Next cache tag invalidation in code |
| Admin order delete | `admin_delete_order` | Tag invalidation added |
| Admin bulk order delete | `admin_bulk_delete_orders` | Tag invalidation added |
| Payment refund | `review_payment_refund` | No direct cache invalidation after the RPC |
| COD/refund SQL functions | SQL migration functions | No direct Next cache invalidation |
| Direct SQL/Supabase update | Direct table update | No direct Next cache invalidation |
| Merchant product save/edit | `saveMerchantProduct` RPC | Tag invalidation added |
| Admin product save/edit | `saveAdminProduct` RPC | Tag invalidation added |
| Merchant hide/delete/archive | Server Actions | Tag invalidation added |
| Merchant availability change | Server Action | Tag invalidation added |
| Admin availability/moderation | Server Action | Tag invalidation added |
| Admin delete/bulk delete | RPC/Server Actions | Tag invalidation added |

The direct SQL/payment/refund routes cannot invalidate Next `unstable_cache` through application code. The current fallback is the 60-second revalidation window. No database trigger or webhook migration was added because no safe, verified invalidation boundary is available.

## 3. Realtime validation

### Source review

- [src/lib/supabase/realtime.ts](src/lib/supabase/realtime.ts)
- [src/components/orders/orders-refresh-control.tsx](src/components/orders/orders-refresh-control.tsx)
- [src/components/storefront/notification-bell.tsx](src/components/storefront/notification-bell.tsx)

Channel keys now distinguish:

- Supabase project URL.
- Explicit user/vendor identity.
- Table.
- Event.
- Filter.

Merchant channels use `vendor_id=eq.<vendorId>`.
Notification channels use `user_id=eq.<userId>`.

The central manager uses reference counting and unsubscribes the final consumer. Login/logout changes the user identity and creates a new identity-scoped channel.

### Unit validation

- Realtime key isolation tests: 4/4 passed.
- Project, identity, table, event, and filter differences are isolated.

### Browser integration

Added [e2e/realtime-validation.spec.ts](e2e/realtime-validation.spec.ts) for:

- Real notification reception.
- Merchant order change reception.
- Two-user notification isolation.
- Offline and reconnect behavior.
- Navigation and account changes.
- Poll fallback UI.

The suite could not run because:

- `MATJARK_RUN_LOCAL_E2E=1` was not enabled.
- Docker/Supabase local daemon was unavailable.
- `npx supabase status` could not inspect Docker because Docker Engine/Docker config was unavailable in the sandbox.

## 4. Browser application coverage

Existing Playwright suites cover local isolated workflows for marketplace, banners, coupons, finance, support, imports, exports, payments, and permissions.

The final Realtime suite is staged but not executed. The existing suite was not run in this final phase because the local Supabase and app environment are unavailable.

## 5. Test results

| Check | Result |
|---|---|
| `npm run typecheck` | Passed |
| `npm run lint` | Passed with no application errors; 34 skill-directory warnings |
| `npm run test:realtime` | 4/4 passed |
| `npm run test:media` | 6/6 passed |
| `npm run test:storage-audit` | 4/4 passed |
| `npm run test:products` | 18/18 passed |
| `npm run test:localization` | Passed |
| `npm run test:products` | 17/17 passed |
| Realtime Browser E2E | Not run; local Supabase/Docker unavailable |
| Production build | Failed in sandbox at Turbopack junction creation |

## 6. Production Build

The production build repeatedly fails when Turbopack tries to create junctions under `.next/node_modules`, for example `sharp` and `rimraf`, with `Access is denied (os error 5)`.

No project setting was changed to hide the build failure.

Required clean environment command sequence:

```bash
npm ci
npm run typecheck
npm run lint
npm run build
```

The build is not considered successful until it completes in Windows or CI outside this sandbox.

## 7. Required Vercel measurements

- TTFB P50/P95.
- Function duration P50/P95/P99.
- Route duration by route.
- Error rate.
- 429/500/504 counts.
- Cold start percentage.
- Active CPU.
- Memory P95.
- Cache hit rate.

## 8. Required Supabase measurements

- Database CPU P50/P95 and peak.
- Disk I/O and cache read ratio.
- Active database connections.
- Connection pool usage.
- Active Realtime connections.
- Realtime event counts.
- `realtime.list_changes`.
- Realtime subscription registrations.
- `pg_stat_statements` for slow queries.
- Notification list and unread counts.
- `get_best_selling_products` P50/P95.
- `pg_timezone_names` call origin.
- `EXPLAIN (ANALYZE, BUFFERS)` for ranking and notification queries.

## 9. Remaining risks

- Direct SQL/payment/refund updates do not invalidate Next best-selling cache tags immediately.
- The Browser Realtime suite is prepared but unexecuted.
- Browser mobile/desktop, offline recovery, and two-account isolation are unmeasured.
- Production build remains blocked.
- No production Before/After numbers exist.
- Supabase and Vercel upgrade decisions cannot be made from code-only evidence.

## 10. Final decision

Do not publish solely from TypeScript, unit tests, or code review.

The implementation is suitable for a staged local environment once Supabase/Docker is available. It requires a clean production build and a browser Realtime run before release readiness can be confirmed.

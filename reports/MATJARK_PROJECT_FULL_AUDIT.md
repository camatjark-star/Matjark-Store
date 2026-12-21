# Matjark Full Project Audit

**Audit date:** 2026-12-21  
**Scope:** current worktree, static source review, local code checks. No production data was written.

## Inventory

- 113 App Router page files across customer, account, merchant, administration, authentication, and used-market routes.
- 30 Route Handlers.
- 84 component files, 37 library files, and 96 Supabase migrations.
- 7 Playwright specs and 19 unit-test files.

All route files were inventoried. Deep review focused on shared request/security paths and the affected checkout, product, image, and dashboard code. This was not a runtime verification of every route: no isolated local Supabase backend was available, so backend and browser behavior remains unverified.

## System map

| Surface | Main path | Components and data path | Security boundary |
| --- | --- | --- | --- |
| Storefront shell | `src/app/layout.tsx` | `StorefrontShell` → `StorefrontFrame` → navigation/session and page | Session presentation is client-side; private operations still require server auth/RLS |
| Product detail | `/products/[slug]` | Product query with vendor/options → gallery and purchase control; related products stream under Suspense | Public product RLS and published vendor filter; cart writes remain subject to RLS and database triggers |
| Image viewer | product route → `/api/product-images/[id]/watermarked` | Product image index → public Storage object → server-side watermarking | Anonymous Supabase query is constrained by product RLS; route validates UUID, index, origin, and public bucket |
| Cart and checkout | `/cart` → `/checkout` | Cart items/options/coupons → checkout preview → `createParentOrder` → transactional RPC | User ownership is checked in actions/RPC and RLS; final prices/options are checked server-side |
| Merchant | `/merchant/*` | Merchant layout → `requireMerchant` → page-specific queries/actions | Vendor ownership and staff permission checks on the server plus RLS |
| Administration | `/admin/*` | Admin layout → `requireAdmin`/staff permission RPC → page actions | Role and scoped permissions are checked server-side; hiding controls is not the security boundary |
| Request auth | `src/proxy.ts`, `src/lib/auth.ts` | Proxy verifies claims; request-scoped auth context shares user/profile lookups | Proxy gates route families; layouts/actions repeat role/ownership checks as appropriate |
| Database | `supabase/migrations/*` | SQL RPCs, triggers, constraints, RLS, Storage policies | Production migrations were not applied during this audit |

## Findings

1. The product gallery had no in-app full-screen viewer. For a thumbnail that could not be shown as a direct public URL, its fallback used the active image index, so the thumbnail could resolve to another image.
2. Product addition performed a local session read followed by a separate remote user lookup, then created the cart item. The client also lacked an immediate duplicate-submit guard.
3. The DevTools discovery path had no dedicated Route Handler and could fall through to the informational catch-all page.
4. ESLint included the preserved `.next-final-audit-20261221` generated output, yielding generated-code lint failures unrelated to application source.
5. Related items are already isolated from the primary product render and use bounded parallel same-store/category queries with ID de-duplication. This path was inspected; it was not reimplemented.
6. Delivery mode changes exist in the worktree with a new migration and unit/pgTAP tests. The migration is pending and has not been exercised against an isolated database.

## Remaining release risks

- The order RPC does not expose a server idempotency key for independent duplicate submissions. The UI guard and unknown-result state reduce accidental repeats from one form instance, but do not prove cross-tab or replay safety.
- RLS, Storage policies, RPC execution, checkout, merchant ownership, and admin permission cases were not run against Supabase.
- Playwright browser journeys were not run. The configured environment points to a remote Supabase host and local-E2E opt-in is false; the suite is guarded against running writes there.
- No comparable local before/after performance run was available.
- The single-fee migration needs isolated database execution and review of child-order reporting/settlement behavior before release.

## Verdict

**Not ready for release based on this audit.** Source checks and unit tests pass, but backend authorization, transactional checkout, browser behavior, migration compatibility, and measured performance have not been proven in an isolated runtime.

# MATJARK Final Completion Report

Updated 10 December 2026

## Scope completed

Before this work, the codebase already contained the customer storefront, merchant onboarding, products, orders, manual payment review, staff permission framework, invoices, and operational dashboards. The main gaps were the merchant financial ledger and settlements, scoped commission management, customer/merchant support workflows, missing order detail routes, and fresh migration replay failures.

This implementation added:

- Additive migration `0053_finance_commissions_support.sql` for commission rules, append-only merchant ledger entries, settlements, support tickets/messages, and order status history.
- Delivery-triggered ledger accrual with idempotency, applied commission snapshots, discounted-subtotal calculation, and a global-rate fallback.
- Merchant finance and transaction pages; staff balance, commission, settlement, and support pages; audited corrections/reversals; settlement reservation, confirmation, and rejection RPCs.
- Customer and merchant support ticket creation/replies, order association, staff status/priority/assignment, private internal notes, and in-app notifications.
- Customer, merchant, and administrator order detail pages with scoped data, status history, invoice previews, and permitted status transitions. The order list pages link to their details. Checkout now routes to a customer-verified success page.
- Direct route exports for compatibility paths and a payment-methods settings view. Remaining route aliases are documented below.
- Repairs to fresh replay of migrations `0001`-`0003`: primary/unique constraints are created before dependent foreign keys, function definitions are terminated, and leading UTF-8 BOMs were removed from migrations `0002` and `0003`.
- A transactional workflow suite in `supabase/tests/database/finance_support_workflows.test.sql` covering customer, merchant, and scoped staff database actions.
- A repeatable authenticated local API E2E script in `scripts/test-e2e-finance-support.mjs`, exposed as `npm run test:e2e:finance-support`. It creates isolated test accounts and exercises Auth, PostgREST, RLS, staff permissions, finance RPCs, and support RPCs against a local Supabase stack.

## Security and accounting

Ledger rows are immutable. Corrections append adjustment or reversal entries with a required reason. Delivered orders accrue once, and the applied rate and amounts are snapshotted. Settlement RPCs lock the merchant row, account for pending reservations, reject overdraws, and append a payout record when an operator records the external transfer reference.

RLS scopes ledger, settlements, support tickets/messages, and order history to their merchant/customer/staff permissions. Internal support notes are not visible to participants. Server Actions and database RPCs perform authorization and input validation; UI visibility is not the security boundary.

## Verification

- `npm run typecheck` - passed after the final code change.
- `npm run lint` - passed after the final code change.
- `npm run test:localization` - passed after the final code change.
- `npm run build` - passed after the final code change in an isolated project copy; Next.js enumerated the customer, merchant, admin, support, finance, invoice, push, attachment, and webhook routes.
- `npm run start -- --port 3100` - started successfully. Public route smoke checks returned HTTP 200 for `/`, `/welcome`, `/products`, `/forgot-password`, and `/checkout/success`; unauthenticated admin, merchant, and account support routes returned the expected HTTP 307 authentication redirects.
- Migrations `0054` through `0059` applied to the isolated local Supabase project on port `55432`; the local schema has 59 migrations.
- `supabase db lint --local` - passed with no schema errors.
- `supabase test db --local` - passed: 4 pgTAP files, 106 assertions.
- `npm run test:e2e:finance-support` against the isolated Supabase Auth/PostgREST stack - passed. Authenticated customer, merchant, and scoped staff sessions exercised delivery accrual, active commission snapshots, support creation and visibility, private staff notes, settlement confirmation, and the resulting merchant balance.
- `npm run test:integration:push` - passed. The isolated fixture verifies 410 subscription cleanup and retry after a temporary provider error.
- `npm run test:e2e:browser` - passed: six Playwright journeys across desktop Chromium (1440×900) and Pixel 7 mobile Chromium. Customer, merchant, and scoped administrator flows cover support attachment upload/download, archived invoice PDF generation/download, push subscription and notification outbox, merchant data scoping, staff permission denial, commission setup, settlement reservation/confirmation, historical ledger preview/commit and reconciliation, internal support attachment reply, webhook signature rejection, event idempotency, and retry processing.

The browser project was copied to a temporary directory with `.env`, `.git`, build outputs, and installed modules excluded. Browser tests used only the isolated Supabase project on localhost ports `55421`/`55432`. The existing `dx` database on port `54322`, the remote project referenced by the workspace `.env`, and the original Next.js server were left untouched. Tests created fixture users and records only in the isolated test project. No reset or destructive database operation was performed.

## Compatibility routes

These paths reuse canonical page implementations directly and do not redirect away from the requested URL: `/account/addresses`/profile, `/account/favorites`/favorites, `/account/security`/password update, `/account/merchant-application`/merchant application, `/orders`/account orders, `/notifications`/account notifications, `/forgot-password`/password recovery form, `/welcome`/home, `/stores/[id]/products`/store products view, `/merchant/register` and `/merchant/request-status`/merchant application, `/merchant/dashboard`/merchant home, `/merchant/products/[id]`/product edit, `/merchant/notifications`/account notifications, `/merchant/store` and `/merchant/settings`/store settings, `/admin/permissions`/roles, `/admin/staff` and `/admin/staff/new`/employees, `/admin/merchants/[id]`/admin store details, `/admin/products/[id]/edit`/product editor, and `/admin/shipping/zones` and `/admin/shipping/rates`/shipping management. `/admin/payment-methods` renders the settings page on its payments tab.

## Remaining work and limits

This is not cleared for production deployment. Desktop and mobile browser journeys pass locally, with viewport overflow checked on the mobile journeys. Production service credentials, external providers, hosted deployment, and real-device push delivery were not available for verification.

- Bank transfers remain manual. MATJARK records the transfer reference; it does not send payouts.
- The webhook endpoint verifies the project’s timestamped HMAC envelope, processes normalized payment events idempotently, and exposes a retry worker. No live payment provider is connected. Production needs a provider adapter or signature-format mapping, provider credentials/secrets, and a scheduled retry caller. Local browser coverage uses test secrets and a synthetic provider event.
- Web Push registration and delivery workers are implemented. Production needs a VAPID key pair, subject, delivery secret, and scheduled worker invocation. Delivery failures (410/temporary 503) are simulated in integration tests; no external push service was contacted.
- Support files use a private Supabase Storage bucket, server-side type/size checks, linked-message access policies, and short-lived signed downloads. Archived PDFs are persisted with hashes and permission-checked downloads. Production Supabase Storage and policies must be deployed through the approved migration process.
- Historical ledger recovery supports bounded preview, explicit fallback commission, audited commit, and duplicate prevention. It was exercised on local test data only. Finance operators must approve the applicable historical commission terms before running against production records.
- Commission rules apply the configured vendor/category rate and snapshot it at accrual. Mixed-category order-line allocation and retroactive recalculation remain outside this implementation.
- Production Supabase/Auth keys, OAuth/email providers, domain/hosting settings, payment credentials, VAPID values, and scheduled worker configuration must be supplied and validated by the operator.

## Workspace preservation

Existing local UI/configuration changes and the user’s working tree changes were preserved. No Git reset/clean, file deletion, destructive database operation, data deletion, or remote database operation was performed.

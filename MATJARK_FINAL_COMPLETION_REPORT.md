# MATJARK Final Completion Report

Updated 9 December 2026

## Work completed in this implementation

- Added additive migration `0053_finance_commissions_support.sql` for date-scoped commission rules, append-only merchant ledger entries, merchant settlements, support tickets/messages, and order status history.
- Added a delivered-order trigger that snapshots the applied percentage and creates one accrual per order. Commission is calculated on product subtotal less order discount, capped at that basis; no unconfigured delivery or service fee is deducted. The existing global rate remains the fallback.
- Added merchant finance summary and transaction screens backed by RLS-scoped ledger data. Merchants can read their own balance, commission, payout, reservation, and correction rows but cannot write ledger entries.
- Added admin commission rules, merchant settlement reservation/confirmation/rejection, and documented ledger adjustment/reversal workflows. Payout confirmation requires a transfer reference and appends a payout ledger row. These actions are permission-checked and audited; money transfers are still performed outside MATJARK.
- Added customer/merchant support ticket creation and replies, an admin support queue, ticket priority/state updates, private internal notes, and in-app notifications. Staff access uses the new `support.manage` permission.
- Added `commissions.manage` and `settlements.manage` scoped staff grants, order status history, customer account navigation to support, and an admin invoice index.
- Added pgTAP schema/security assertions in `supabase/tests/database/finance_support.test.sql`.
- Corrected the payment-method route to open the payment settings tab. Other compatibility aliases remain only where they resolve to an existing matching workflow (staff/employees, permissions/roles, and shipping zones/rates).

## Security and accounting behavior

Ledger writes are available only to database triggers and privileged RPCs. Ledger updates/deletes are rejected. Settlement RPCs lock the merchant row, account for reserved pending settlements, and reject amounts beyond the available balance. Settlement confirmation records an immutable payout entry and the confirming staff profile. Corrections require a reason; reversal links to one original entry and cannot be duplicated.

Customer and merchant support messages are scoped to the ticket participants. Internal notes are excluded from participant reads. Ticket and finance management routes require the matching staff permission, with enforcement in Server Actions and RLS/RPC checks.

## Verification

- `npm run typecheck` — passed in final post-edit run.
- `npm run lint` — passed in final post-edit run.
- `npm run test:localization` — passed in final post-edit run.
- `npm run build` — passed in final post-edit run and listed the implemented routes.
- `supabase db lint --local` and `supabase test db --local` — could not connect because no database is listening at `127.0.0.1:54322`. Migration 0053 and pgTAP assertions have therefore not been executed against PostgreSQL in this workspace.
- No customer/merchant/admin browser E2E was run. No seeded test accounts or running local Supabase instance were available. The new pgTAP suite is present but awaits a local database.

## Remaining work and limits

This implementation is not yet verified as production-ready. Migration 0053 must be applied and tested on a safe local/staging database before deployment. Then the finance/support flows need E2E testing with test customer, merchant, and permission-scoped staff accounts.

- Settlement transfers are manual. The confirmation reference is recorded, but payment execution and payout proof upload are not integrated.
- No payment gateway provider or signed webhook integration is configured. Existing Vodafone Cash/InstaPay receipt review remains manual.
- Web Push, VAPID key setup, service-worker subscription management, and support attachment uploads are not implemented.
- Commission rules are scoped by vendor and the vendor's primary category, with a global fallback; product-level/category-mixed order allocation and retroactive commission recalculation are not implemented.
- Legacy delivered orders are not backfilled into the ledger by this migration; this avoids inventing historic commission terms. A reviewed, idempotent opening-balance/backfill process is needed if required.
- Dedicated commission history is represented by rule rows and audit logs; no separate versioned commission-history table exists.
- Invoice display/printing remains the existing HTML flow; server-archived PDF generation is not implemented.
- Full responsive visual/device testing and the end-to-end purchase/security matrix remain outstanding.
- Production Supabase URL/keys, Google OAuth provider settings, payment provider credentials, VAPID keys, production domain, and Vercel deployment configuration must be supplied/configured by the operator as applicable.

## Workspace preservation

Existing unrelated tracked deletions and `.gitignore` changes were present in the workspace. They were left untouched; no Git reset/clean, data deletion, or remote database operation was performed.
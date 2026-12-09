# MATJARK Production Readiness

Status: **Implementation in progress; not cleared for production deployment.**

## Ready in code, pending database verification

- Merchant ledger accrues once when a merchant order transitions to delivered. The commission rate and commission amount are snapshotted in the ledger row.
- Merchant balance, reserved payout, and available balance are calculated from ledger/settlement records.
- Settlements support reservation, partial/full amounts within available balance, manual confirmation with a transfer reference, rejection, and audited append-only payout/correction entries.
- Commission rules support a global fallback and active date-scoped vendor/category rules, with vendor+category rules taking precedence over vendor-only and category-only rules.
- Support tickets support customer or merchant requests, order association, conversation replies, internal staff notes, priority/status changes, and in-app notifications.
- Staff grants include support, commissions, and settlements, enforced by application authorization and PostgreSQL permission checks.

## Mandatory before production

1. Start a local Supabase database and apply migrations through 0053 in a disposable local environment.
2. Run `supabase db lint --local` and `supabase test db --local`; resolve every migration and pgTAP failure.
3. Run authenticated end-to-end tests for customer tickets, merchant-scoped ledger visibility, commission accrual, staff permission boundaries, settlement reservation/confirmation/rejection, and order status transitions.
4. Review the initial commission fallback rate and explicitly decide whether/how historical delivered orders receive opening ledger entries. The migration intentionally does not backfill them.
5. Confirm commission calculation policy, especially discount responsibility, mixed-category products, refunds/returns, and any merchant-paid fees.
6. Configure production Supabase credentials, OAuth provider, domain, and email delivery. Configure a real payment provider/webhook before exposing automatic online payment.
7. Configure payout proof storage, support attachment storage, and Web Push/VAPID only if those workflows are required.
8. Complete cross-device RTL/responsive and production deployment checks.

## External money movement

MATJARK records settlement decisions and transfer references but does not send payouts. Vodafone Cash/InstaPay receipt approval remains a manual payment review flow. No automatic collection, refund, or payout should be represented as active until a provider integration is configured and verified.

## Current checks

TypeScript, ESLint, localization, and production build checks all passed in the final post-edit run. Local database checks were attempted but could not connect to `127.0.0.1:54322`; PostgreSQL migration and pgTAP results are not yet verified.
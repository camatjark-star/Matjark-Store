# MATJARK Production Readiness

Status: **Local completion verified; production rollout still needs external configuration.**

## Verified

- Migrations `0054`–`0059` are applied to the isolated local Supabase project; 59 migrations are present.
- `supabase db lint --local` reports no schema errors.
- `supabase test db --local` passes 106 pgTAP assertions across four database test files.
- TypeScript, ESLint, localization checks, and the production build passed after the final code change.
- Database workflow coverage exercises customer and merchant tickets, ticket visibility boundaries, merchant order delivery, commission accrual, staff commission management, ledger immutability, internal support notes, settlement confirmation, and balance reconciliation.
- Authenticated local API E2E (`npm run test:e2e:finance-support`) passes using customer, merchant, and permission-scoped staff accounts against Supabase Auth and PostgREST. It verifies ledger accrual, commission snapshots, support access controls, settlement recording, and the final balance.
- `npm run test:integration:push` passes with simulated expired (410) and transient (503) delivery outcomes.
- Playwright passes all six customer, merchant, and scoped-administrator journeys in desktop Chromium (1440×900) and Pixel 7 mobile Chromium. Coverage includes attachment upload and signed download, archived PDF invoices, push subscription/outbox creation, finance and commission actions, historical ledger backfill preview/commit, role/data isolation, and signed/idempotent/retried webhook events.

## Before production

1. Supply production Supabase URL and keys, Auth providers, OAuth/email configuration as required, domain, and hosting; deploy migrations through the normal reviewed production pipeline.
2. Configure a VAPID public/private pair, `VAPID_SUBJECT`, and `PUSH_DELIVERY_SECRET`; schedule the push delivery worker. Real push-provider delivery has not been tested.
3. Connect the chosen payment gateway. The local endpoint uses a timestamped HMAC envelope and normalized event shape; gateway-native signature formats require a provider adapter or mapping. Supply webhook secrets, enable the provider, and schedule webhook retries. No live payment credentials are present.
4. Operators must approve historical commission terms before running the backfill against production records. The local preview/commit, reconciliation, and duplicate-prevention flow is tested.
5. Agree finance policy for mixed-category orders, merchant-paid fees, refunds, and future category changes. Current commission matching uses the configured vendor/category rate.
6. Execute bank/mobile wallet transfers outside MATJARK and record the confirmation reference; the app does not move funds.
7. Validate production Supabase Storage policies/bucket and review the completed responsive journeys on target physical devices if required by release policy.

## Money movement

MATJARK records settlement decisions, ledger entries, and transfer references. Operators execute bank/mobile-wallet transfers outside the app and record the reference. The app does not claim to initiate or verify those external transfers.

## Known limits

Locally implementable flows are complete and verified. Production credentials and provider configuration are not present in this workspace, and no live gateway, external push service, payout transfer, production deployment, or physical-device run was performed.

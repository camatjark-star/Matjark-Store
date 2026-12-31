# Database Repair Plan

No production repair was run by the assistant. The user's `db push` attempt from the Matjark root was rejected at migration-history validation. Priorities below distinguish local preparation from deployment approval.

| Priority | Problem / evidence | Apps | Local resolution | Migration / data | Test and rollback |
|---|---|---|---|---|---|
| P0 | Earlier publish logs reported a missing variants mapping relation; earlier attempts also hit the merchant-category guard | Control; customer catalog affected after publish | 0150 is listed remotely from Control; verify its live relation and ACLs before considering another change | No pending migration from Control's reported ledger | Run existing local supplier SQL test on a restored clone |
| P1 | 0142/0143 local histories diverge | All share the project | Retain Control as the prior recorded migration source; preserve Matjark originals in archive | No data change to resolve file history | Compare current ledger and live function bodies before any deployment; do not repair ledger |
| P1 | Checkout preview function absent from older production dump | Matjark checkout | Query current production; only if absent, review candidate 0145 | Function-only candidate; no table/data changes expected | Test function and grants against cloned schema; rollback to prior absence only after verifying no caller depends on it |
| P1 | Driver nested migration copy has no Git history | Driver | Keep one authoritative migration stream; document nested copies; do not synthesize history | No database change | Confirm app DB contracts against shared schema after restoring a local DB |
| P1 | Full production schema/row-count comparison unavailable | All | Obtain a current read-only schema dump and migration ledger through authorized tooling | No production change | Hash redacted schema artifact; record exact capture time and project |
| P1 | RLS/functions/triggers not exercised in an isolated DB | All | Restore schema/seed fixtures into a disposable local Supabase project | Test data only | Run SQL tests, RLS role matrix, migration replay, and data-integrity checks; destroy only the disposable environment |
| P2 | Index/performance evidence absent | All | Run bounded `EXPLAIN (ANALYZE, BUFFERS)` on staging and inspect `pg_stat_statements` | No index until a measured query needs one | Compare plans/latency; rollback an added index in staging before production proposal |

## Deployment dependencies

1. Use `Matjark-Control/supabase/migrations` as the sole migration authority for the shared Supabase project. Matjark and Driver consume this schema; do not run `db push` from their divergent migration folders.
2. The user's read-only Control migration list reports Local=Remote through 0150; there is no pending migration to push from the authority.
3. Verify SQL bodies for remote 0147-0150; ledger versions alone do not prove the live objects match.
4. Verify whether production has 0145/0146 entries and whether `get_global_checkout_payment_preview()` exists.
5. Replay the exact chain in a disposable Supabase/PostgreSQL clone, including 0150.
6. Run all SQL tests, including the existing central-local-product publication case.
7. Produce and review exact deployment SQL, impact, backup/PITR evidence, and rollback steps if a further change is required.
8. Wait for explicit approval before applying any production SQL.

No rows, orders, users, roles, or product data should be edited to work around the trigger error.

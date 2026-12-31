# Database Unification — Final Status

> **Update 2026-12-31:** The missing root copies of 0144 and 0147-0149 were restored byte-for-byte from Control/Driver, resolving the CLI's missing-version error. A read-only production check then found the supplier-to-store mapping table had RLS enabled but no policies, which made Control's authenticated visibility check falsely report published products as hidden. Migration 0155 adds a catalog-admin-only read policy; it is local-only and has not been applied. Historical 0142/0143 SQL-body conflicts and full schema equivalence remain open.

**Overall:** Incomplete; production-safe repair is prepared locally but not validated on a database clone or applied.

## Completed

- Continued from existing migration audit records and archives instead of replacing them.
- Earlier migration-count notes predate restoration of the missing root files and migrations 0153-0154; use the latest linked migration-list output for current version parity.
- Verified 132 exact common migrations between Matjark and Control and 135 exact common migrations between Control and Driver's nested copy through 0144.
- Confirmed the source-level 0142 return-type/behavior conflict and the 0143 checkout/category migration collision.
- Identified the local publish failure mechanism from the exact runtime message and the saved production-schema snapshot.
- Preserved the original local Control 0149 body after the user's CLI output showed that remote version 0149 exists. Added Control 0150 for the missing variants mapping relation; the user later reported Local=Remote through 0150. The live object and ACLs were not independently queried. The existing SQL database test covers central local product publication and its variant mapping.
- Ran independent TypeScript, lint, and application unit checks; results are in [`DATABASE_TEST_REPORT.md`](./DATABASE_TEST_REPORT.md).
- Restored Matjark root migrations 0144, 0147, 0148, and 0149 from byte-identical Control/Driver copies. SHA-256 comparisons match across all three projects.
- Re-ran `supabase migration list --linked` from the Matjark root after restoration. Every listed local version matches its remote version through 0154; there are no remote-only versions in the output.
- Verified the affected product through anonymous PostgREST and the running Matjark app: the DB public-visibility function returns true, and the product appears in `/products` and `/store`.
- Updated Control's admin visibility reads to use its server-only service client for the protected supplier-to-store mapping, so an absent authenticated RLS policy cannot produce a false “not visible” status.
- Added migration 0155 in all three projects to restore the intended catalog-admin-only SELECT policy on the mapping table. It remains unapplied to production.

## Not completed

- Full production catalog/schema/function/trigger/RLS/index/extension/row-count inspection.
- Verification of the current production return type of `set_local_dropship_product_category` and existence of `get_global_checkout_payment_preview`.
- PostgreSQL/Supabase replay, database tests, RLS testing, migration validation, and end-to-end data-integrity tests.
- A complete current TypeScript/lint/unit/integration/database/build matrix for all three projects.
- Full source provenance for Driver beyond a byte-identical local copy in a nested untracked directory.

## Production state

No database write, migration application, data change, RLS change, or migration-ledger repair was performed by this work. The root ledger reports Local=Remote through 0154, with 0155 local-only. The 0155 policy is required to fix authenticated catalog-admin mapping reads. The service-role read in Control is the immediate application fix. The proposed `migration repair --status reverted` is unnecessary and would alter migration history; `db pull` is unnecessary to resolve this missing-version error.

## Required next gate

Run read-only catalog checks for the variants relation and public visibility predicate, then test the migration chain and SQL regression suite in a disposable clone. Reconcile the remaining 0142/0143 content conflicts without rewriting applied migration history. Do not use `migration repair` to address the now-resolved missing-file error.

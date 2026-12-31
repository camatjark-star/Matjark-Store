# Database Unification Audit

**Status:** Partial audit; production and isolated-database verification remain incomplete.  
**Updated:** 2026-12-31 (UTC+02:00)

## Scope and evidence

The three independent applications point locally to Supabase project `msslufrbxcvnwmdrseyb` in their `.temp/project-ref` metadata. This confirms local linkage metadata only; it does not prove that the live schema matches any local migration.

The audit continued the prior work in [`supabase/diagnostics/migration-audit`](../supabase/diagnostics/migration-audit/). In particular:

- [`WORKSPACE_STATUS_2026-12-31.md`](../supabase/diagnostics/migration-audit/WORKSPACE_STATUS_2026-12-31.md) records a previous read-only `supabase migration list --linked` result through 0144.
- [`remote-public-schema.sql`](../supabase/diagnostics/migration-audit/remote-public-schema.sql) is a saved schema snapshot dated 2026-12-29. It is not a live query from this continuation.
- [`migration-sha256-compare-20261231.csv`](../supabase/diagnostics/migration-audit/migration-sha256-compare-20261231.csv) contains the Matjark-versus-Control migration hash comparison.

No production SQL was run by the assistant. The user's pasted `supabase db push` output shows the CLI stopped during migration-history validation; it does not show migration application. The same output reports remote ledger versions 0144, 0147, 0148, and 0149 that are missing from the Matjark-root migration directory.

The user subsequently ran the read-only `supabase migration list --linked` from Matjark-Control. Its Local and Remote columns match for every listed version through 0150, including 0147-0150. This confirms migration-ledger alignment from Control's workdir; it does not verify each migration body against production objects or the other two apps' migration directories.

The user selected Matjark-Control as the sole migration authority for the shared Supabase project. Matjark and Driver remain independent applications but must not run `db push` from their divergent migration directories.

## Confirmed findings

1. The local migration histories diverge at 0142 and 0143. Control and Driver have byte-identical copies through 0144; Driver's copy is nested at `Matjark-Driver/supabase/supabase/migrations` and is not tracked by its one-commit Git history.
2. The latest Control logs show two independent schema failures: the stale category guard routes a central local product (`vendor_id IS NULL`, `local_store_id IS NOT NULL`) through the merchant `vendor_categories` check, and `public.local_dropship_platform_store_variants` is absent at the application's current database target.
3. Migration versions 0149 and 0150 are reported in the remote ledger. The local 0149 body match and the actual live relation/RLS state have not been independently queried after the listing. Migration 0150 is the additive fix for the missing variants relation.
4. The existing Control database test exercises central local product publication and verifies the variants mapping at `supabase/tests/database/local_dropshipping.test.sql` around lines 99-130.
5. Matjark's 0143 checkout-preview migration conflicts numerically with Control's 0143 category-store migration. A compatibility candidate exists outside the active migration directory at `supabase/diagnostics/migration-audit/proposed-not-active/control/0145_global_checkout_payment_preview_compat.sql`; it has not been validated against the current production schema.

## Current validation

- TypeScript and ESLint passed independently in all three projects. Control ESLint reported 8 warnings.
- The executed non-database unit suites passed: Matjark 51, Control 71, Driver 8 (130 total). Matjark's gated push-delivery test did not run because `MATJARK_RUN_LOCAL_E2E=1` was not set.
- Production builds could not complete: Next.js/Turbopack was denied permission to create dependency junctions by the sandbox.
- Supabase/Docker database testing is blocked in this sandbox: the Supabase CLI shim could not launch, and Docker could not connect to its engine. The user separately obtained the read-only Control migration list described above.

These results do not prove schema compatibility, RLS correctness, migration replayability, or production function state.

## Highest-priority risks

| Priority | Finding | Impact | State |
|---|---|---|---|
| P0 | Earlier runtime log reported missing variants relation; Control migration list now includes 0150 remotely | Blocks publishing local supplier products if the relation is still absent | Ledger aligned through 0150; live relation and public visibility still need a read-only check |
| P1 | `db push` from Matjark root cannot find remote versions 0144/0147/0148/0149 locally | CLI cannot validate/apply from this divergent migration directory | Do not repair ledger or copy files blindly; inspect from Control's migration workdir |
| P1 | Checkout preview function is absent from the 2026-12-29 schema snapshot | Global checkout may call a missing RPC | Current production state unverified; 0145 candidate exists |
| P1 | Driver migration history exists only as a nested untracked copy | Accidental divergent migration management | 135 files match Control byte-for-byte; no Driver history to restore |
| P1 | No isolated PostgreSQL/Supabase replay or RLS tests ran | SQL behavior and data safety remain unproven | Blocked by Docker/CLI access |

See the remaining reports for evidence, severity, and safe next steps. No schema consolidation or production repair is declared complete.

# Production Deployment Plan

**Approval state:** Not approved; no production SQL has been run.

## Remote ledger mismatch from Matjark root

The user ran `supabase db push` from `D:\Matjark`. Supabase reported remote versions 0144, 0147, 0148, and 0149 missing from that directory and aborted at history validation. This is consistent with the root migration folder ending at its conflicting 0143. Do not follow the CLI's suggested `migration repair`; do not copy files with colliding 0142/0143 versions into the root. The prior audit identifies Control as the migration source to inspect.

## Candidate change: missing variants relation

The remote ledger output includes version 0149, but does not establish that its SQL body matches the local file. The original [Control 0149](../Matjark-Control/supabase/migrations/0149_local_product_category_store_guard.sql) is restored locally with SHA256 `95FFED30A883D79F780FBF4302CE2BA26A3C4C2E21861F5DE71CFF18C4331E4C`.

The [Control 0150](../Matjark-Control/supabase/migrations/0150_local_platform_store_variants_relation.sql), SHA256 `6EECDC21DEC3F64840EC6FF9D2132C7B6E10FECD50FB1275A9BBC54DA3BEF181`, creates `public.local_dropship_platform_store_variants` if absent, using the exact definition from Control 0142. It creates the lookup index, enables RLS, denies anon/authenticated table access, and grants the expected service-role access. It performs no DML and does not replace 0149. The user's Control migration list reports version 0150 as applied remotely; the live object and permissions still need read-only verification.

### Preconditions

1. Obtain a current, timestamped schema-only backup and confirm a restorable backup/PITR point.
2. Query the actual production function definition, trigger attachment, owner, ACL, migration ledger, and target schema.
3. Use a read-only migration listing from Control's workdir and verify production function bodies for 0149. Do not push.
4. The newer user-provided Control migration list shows Local=Remote through 0150, so no migration is pending from that workdir. Verify the live table, function, and RLS state with read-only catalog queries; a ledger entry alone is not schema proof.
5. Replay the exact chain on an isolated clone and run `supabase/tests/database/local_dropshipping.test.sql`, especially its publication case.
6. Confirm the application release and migration ownership. Do not run `db push` from Matjark root or Driver; the migration histories are not identical.
7. Present any required production change with complete SQL and rollback details for explicit approval.

### Rollback

0150 is now listed in the remote ledger from the user's Control migration list, so it is not a pending deployment from that workdir. Do not drop or reapply it. Any repair needs a fresh read-only schema check and a reviewed forward migration.

## Candidate checkout compatibility

[`0145_global_checkout_payment_preview_compat.sql`](../supabase/diagnostics/migration-audit/proposed-not-active/control/0145_global_checkout_payment_preview_compat.sql) is a proposed inactive migration whose SHA matches Matjark's 0143 source. It must not be promoted until a fresh production query confirms the function is absent and its dependencies/ACLs are reviewed on a clone.

## Prohibited actions remain prohibited

No `db push`, `db reset`, migration repair, data edit, RLS change, or production SQL is authorized by this report. A backup and a tested clone are required before proposing execution; explicit user approval is required before execution.

# Production Schema Comparison

**Status:** Partially evidenced; a later read-only linked migration-list check and targeted live category-routing checks were performed on 2026-12-31. This is not a full schema comparison.

## Evidence available

- Project ref: `msslufrbxcvnwmdrseyb`.
- The prior [workspace status report](../supabase/diagnostics/migration-audit/WORKSPACE_STATUS_2026-12-31.md) records a read-only linked migration-list result through 0144. It does not record a full function-body comparison.
- The saved [public schema dump](../supabase/diagnostics/migration-audit/remote-public-schema.sql) was last written 2026-12-29 23:47 (local time). Its `public.enforce_product_vendor_category()` body lacks the central-local-product branch and raises `The platform category must belong to the selected store` when the product has a non-null platform category but no matching `vendor_categories` row.
- The user supplied a newer runtime error with that exact message while publishing a local supplier product. This corroborates the failure mechanism, but is not a query of current `pg_proc`.
- A subsequent runtime log reports `42P01: relation "public.local_dropship_platform_store_variants" does not exist`. This confirms that the relation is missing at the application's current database target. The Control 0142 source defines it; current presence of related constraints, policies, and other 0142 objects has not been enumerated.
- The user's later `supabase db push` output reports remote migration versions 0144, 0147, 0148, and 0149 missing from the local directory used by that command. The command was run from `D:\Matjark`, whose active migration set is divergent; this is migration-history evidence, not proof of SQL-body equality.
- After that output, the four missing migration files were restored to the Matjark root from Control/Driver. SHA-256 hashes match across all three projects. A fresh read-only `supabase migration list --linked` from `D:\Matjark` reports local and remote versions matching through 0154.
- A later read-only check observed the canonical `ensure_local_category_store` behavior and the affected product associated with the active `local-products` store. No production SQL write was made by this work.
- For product `f70d1fae-b46a-4915-8169-1f20dacd0741`, read-only checks found the source, provider, active store, category, and platform mapping all valid; `is_local_platform_product_public()` returned true. Anonymous PostgREST and the local customer app both returned/rendered the product.
- The mapping table has RLS enabled and authenticated SELECT privilege but no `pg_policy` rows. That explains the Control admin badge: its session-bound query returned no visible mapping. A forward migration 0155 adds the intended admin-only SELECT policy; it is local-only.

## Production comparison matrix

| Object / state | Production evidence | Local evidence | Conclusion |
|---|---|---|---|
| Migration ledger | Read-only list matches through 0154 | 0144/0147/0148/0149 match byte-for-byte; 0155 is new and local-only in all three projects | The original missing-version error is resolved; 0155 remains pending |
| Supplier mapping read policy | RLS enabled, authenticated SELECT grant, no policy rows | 0155 grants SELECT to authenticated and restricts rows to catalog managers/super-admin | Control now uses its server-only admin client for current status; apply 0155 only after migration review |
| Affected product public visibility | Visibility RPC returns true; anonymous REST returns one row | Root app renders the product on `/products` and `/store` | Public catalog visibility works; Control's prior hidden label was an RLS read false negative |
| `enforce_product_vendor_category()` | 2026-12-29 snapshot is the pre-local-store guard; current user log emits that guard's exact error | Control 0142 has a `vendor_id IS NULL` local-store validation branch | Strong evidence of a stale live function body; current definition still needs a read-only query |
| `local_dropship_platform_store_variants` | Current runtime reports relation absent | Control 0142 defines the table, constraints, index, RLS, and service-role ACL | Confirmed absent at the app's current target; full schema drift around 0142 remains unknown |
| `set_local_dropship_product_category(uuid,uuid)` | Current return type not verified. The older saved dump predates the prior 0144 ledger result | Matjark 0142 returns `boolean`; Control 0144 returns `uuid` | Do not infer the live return type from the migration ledger |
| `get_global_checkout_payment_preview()` | Not present in the 2026-12-29 dump; no current live query | Matjark 0143 defines `returns jsonb`; two Matjark call sites invoke it | Current existence, ACL, return shape, and dependencies are unverified |
| Tables, columns, FKs, indexes, policies, extensions, row counts | Not re-read in this continuation | Local SQL files and earlier snapshots exist | No claim of full production-schema equivalence |

## Unavailable evidence

No current production query was made for `pg_proc`, `pg_trigger`, `pg_class`, `pg_constraint`, `pg_policies`, `pg_indexes`, extension versions, migration-ledger rows, or table row counts. Do not treat files in `supabase/diagnostics` as a substitute for a fresh read-only snapshot.

No customer, merchant, order, or credential values were exported into this report.

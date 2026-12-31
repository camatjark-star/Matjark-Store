# Migration History Audit

## Current local counts and paths

| Project | Active/copy path | Files in working tree | Git state |
|---|---|---:|---|
| Matjark | `supabase/migrations` | 134 | Git history available; contains its own 0142 and 0143 |
| Matjark-Control | `supabase/migrations` | 139 | HEAD contains 135; 0147-0150 are untracked additions |
| Matjark-Driver | `supabase/supabase/migrations` | 135 | Nested copy; 0 migration files tracked at Driver HEAD; only one commit exists |

The prior Control count of 135 is its Git HEAD through 0144. The current working tree adds 0147, 0148, the restored 0149 source, and new 0150. The earlier 132 count came from the older 2026-12-30 state ending at 0141.

## Cross-project comparison

- Matjark and Control share 132 filenames whose SHA256 contents are byte-identical.
- Matjark-only contested files: `0142_local_products_unified_store.sql` and `0143_global_checkout_payment_preview.sql`.
- Control-only historical files: `0142_local_category_store_and_paid_supplier_dispatch.sql`, `0143_local_category_store_auto_assignment.sql`, and `0144_local_dropship_product_category_rpc.sql`.
- Control and Driver share 135 migration filenames, all byte-identical. Driver's files are not tracked in its Git history and are in the nested path; they are evidence of a local copy, not a trustworthy independent history.
- The prior full Matjark/Control manifest is [`migration-sha256-compare-20261231.csv`](../supabase/diagnostics/migration-audit/migration-sha256-compare-20261231.csv).

## Contested and new migration digests

| Project | File | SHA256 | Provenance / production status |
|---|---|---|---|
| Matjark | `0142_local_products_unified_store.sql` | `ED19375432EA17E547067522626815D2856C82068B4CACC21E3C99F4F066C072` | Matjark local history; not the 0142 filename recorded in the prior production-ledger report |
| Control / Driver copy | `0142_local_category_store_and_paid_supplier_dispatch.sql` | `245A3B47FC3B179981BFA6E3DAAEA0BCF282786C5D89B793B408482EF86D850A` | Control local history; prior report says the 0142 version is recorded remotely, but no current body comparison |
| Matjark | `0143_global_checkout_payment_preview.sql` | `47DD687DCE19A541CCE8079A79BF201DF76884AEA10D07ADA05A04D402E18B` | Matjark local history; the prior remote ledger assigns 0143 to a different migration |
| Control / Driver copy | `0143_local_category_store_auto_assignment.sql` | `EF4A8BC0B657EC592157D0C85E1CCA25DD522388EFF13B6E499B6E04B42391E3` | Control local history; previous ledger report lists this version as remote 0143 |
| Control / Driver copy | `0144_local_dropship_product_category_rpc.sql` | `29B4EAD6467D6A56F16AA77B49813FAA51AEBF05CD63B350861C139A256647C6` | Control local history; previous ledger report lists 0144 remotely; SQL body not rechecked live |
| Control | `0147_codpartner_integration.sql` | `5533B2C31DFF3433A18A68294315E74507A339C5805B1ED659BABCF41543456D` | Untracked locally; remote ledger version reported present; body match unverified |
| Control | `0148_local_supplier_publish_variant_cost.sql` | `71D9172764F8C9A6A485FECF1D9248D311E9DFCFF4E33E027CDAD0099E9E098` | Untracked locally; remote ledger version reported present; body match unverified |
| Control | `0149_local_product_category_store_guard.sql` | `95FFED30A883D79F780FBF4302CE2BA26A3C4C2E21861F5DE71CFF18C4331E4C` | Restored original local 0149; remote ledger version reported present; body match unverified |
| Control | `0150_local_platform_store_variants_relation.sql` | `6EECDC21DEC3F64840EC6FF9D2132C7B6E10FECD50FB1275A9BBC54DA3BEF181` | New local migration; user reports version 0150 present remotely; live object not re-queried |

## Archives, source, and history recovery

- [`source-archive`](../supabase/diagnostics/migration-audit/source-archive/) preserves prior Matjark/Control variants and drafts.
- [`remote-source`](../supabase/diagnostics/migration-audit/remote-source/) contains selected previously retrieved migration sources, including 0140 and 0141.
- [`proposed-not-active`](../supabase/diagnostics/migration-audit/proposed-not-active/) contains candidate migrations, including 0145 for checkout compatibility and a separate local catalog checkout proposal. These are not active migrations.
- Driver's nested 135-file copy is byte-for-byte recoverable from Control through 0144, but Driver's Git history cannot establish its origin. Do not create another history or run migrations from Driver.

The final working tree keeps migration names and numbering intact; the original local body of 0149 was restored after the remote ledger output showed 0149 as present. No source was inferred solely from a matching number.

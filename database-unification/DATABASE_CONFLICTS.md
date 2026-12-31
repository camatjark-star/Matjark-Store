# Database Conflicts

## P0 — Local-product publish rejected by the category guard

**Evidence:** The user supplied the live failure message `The platform category must belong to the selected store`. The saved 2026-12-29 schema snapshot shows `enforce_product_vendor_category()` going directly from global-product handling to merchant `vendor_categories` checks. It has no branch for `vendor_id IS NULL` and a populated `local_store_id`; such a product therefore fails the merchant-category check.

**Impact:** Local supplier publication fails; the source product remains in review and is not exposed as a central local product.

**Local repair:** The original [Control Migration 0149](../Matjark-Control/supabase/migrations/0149_local_product_category_store_guard.sql) contains the local-store guard; the latest CLI output lists version 0149 in the remote ledger, but does not prove its SQL body. The missing relation is addressed separately by [Control Migration 0150](../Matjark-Control/supabase/migrations/0150_local_platform_store_variants_relation.sql), which creates the exact table, constraints, index, and service-role-only access from Control 0142 if absent. It does not update rows. The existing `local_dropshipping.test.sql` exercises publication and variant mapping at lines 99-130.

**Validation:** Not run on PostgreSQL. The user reports version 0150 present in the remote ledger; the actual relation and its ACL/RLS state were not queried afterward. The missing-relation error occurred later in the RPC; category handling and the relation are distinct requirements.

## P1 — 0142 RPC return-type and behavior conflict

| Definition | Return | Behavior |
|---|---|---|
| Matjark 0142 | `boolean` | Updates `manual_category_id`, emits a review event, returns `true` |
| Control 0144 | `uuid` | Ensures/returns a local category-store ID and synchronizes the central local product category/store |

Only Control calls this RPC, in three `reviewLocalSupplierProduct`/import/sync paths. Each call checks that the result is truthy; the application does not branch on a boolean versus a string UUID. However, the required side effect is the Control behavior, not Matjark's manual-category-only behavior. Driver and Matjark have no call sites.

The actual current production return type remains unverified. Keep the Control UUID contract; do not `DROP FUNCTION` or attempt an incompatible `CREATE OR REPLACE` based on the Matjark file.

## P1 — 0143 global-checkout/category-store collision

- Matjark 0143 defines `get_global_checkout_payment_preview() RETURNS jsonb`; Matjark invokes it twice.
- Control 0143 defines local category-store functions and a product trigger.
- The previous linked-ledger report lists Control's 0143 remotely. The 2026-12-29 schema snapshot does not contain the checkout-preview function, but that snapshot predates the recorded 0142-0144 state.
- A proposed, inactive 0145 compatibility file exists. Current production existence and function ACL/shape are unknown.

Do not rename, replace, or reuse historical 0143. First query production read-only; only if the function is absent, review and test the new 0145 candidate on a clone.

## P1 — Driver migration path and provenance

Driver contains 135 byte-identical copies of Control migrations under `supabase/supabase/migrations`, but none are tracked at Driver HEAD. The root `supabase/config.toml` and nested migration directory do not form a verified independent Driver history. Keep one migration source; do not treat Driver's copy as a second stream.

## P2 — Root CLI workdir does not contain remote migration versions

The user's `db push` from `D:\Matjark` reports remote versions 0144, 0147, 0148, and 0149 as missing locally. The root migration directory ends at 0143 and its 0142/0143 files conflict with Control. Do not run migration repair or copy same-version files blindly. Use Control as the previously recorded migration source for a read-only list and body review; do not push.

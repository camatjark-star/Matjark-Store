# Carrier routing and migration status — 2026-12-31

## Fulfillment rule

Registered merchant stores keep their existing `platform` or `store` driver flow. A merchant product with an active local supplier link is sent through a shipping carrier. Products owned by the central `local-products` storefront are also carrier fulfilled. Global fulfillment remains on its existing global carrier path. Carrier orders have no platform or store driver assignment.

## Read-only production findings

The latest read-only linked migration list reports versions through 0154. A later read-only production query also observed the canonical category-store helper and corrected product association. These observations appeared after an earlier check that showed the pre-carrier state; no production write was executed by this work, so the change occurred outside this session's SQL operations.

The live schema is ahead of the older workspace audit: the active `local-products` store exists, orders and supplier orders have `local_store_id`, and local supplier enqueueing preserves merchant or central-store ownership. The latest read-only check found the carrier route, carrier dispatch guard, and customer supplier tracking RPC in place. A read-only call to `ensure_local_category_store` returned the active canonical store, and the affected product was associated with that store and its category section.

The remote migration ledger exposes versions, not the applied SQL checksum. The exact SQL originally recorded as 0152 cannot be reconstructed from the ledger alone. The latest live behavior checks corroborate the carrier and category-routing behavior, but do not prove full migration-body equivalence.

The read-only RLS check found RLS enabled on local supplier orders and supplier order items. Their current policies are scoped to staff permissions and the owning merchant. The central supplier mapping table also has RLS and no direct client read policy. The new customer tracking RPC exposes provider and shipment fields only, not supplier cost fields.

## Admin visibility mismatch

The affected product itself is publicly visible: the database visibility predicate returns true, anonymous PostgREST returns the product, and the running Matjark app renders it in `/products` and the `/store` latest shelf. The misleading Control badge came from a separate issue: `local_dropship_platform_store_products` had RLS enabled and an authenticated SELECT grant but no policy, so Control's session-bound visibility query could not see the active mapping. Control now reads that mapping through its server-only admin client. Migration 0155 restores a `catalog.manage`/super-admin-only RLS policy for authenticated admin reads. It is prepared locally and not applied to production.

## Local forward migrations

Added `0153_local_supplier_carrier_routing.sql` independently to Matjark, Control, and Driver. All three copies have SHA-256 `7E05D75877F8F2BE3CF32B16CC82EB4A20B87843B2E16EB9A5670884242665C7`.

0153:

- Allows `carrier` for local orders and requires carrier orders to have no driver IDs.
- Routes central local products and merchant products with active supplier links to carrier child orders. Ordinary merchant products retain the store's configured driver mode.
- Keeps supplier-linked lines out of merchant coupon calculations.
- Gates platform dispatch, manual assignment, offers, and acceptance to registered merchant-owned orders.
- Adds customer-owned local-supplier tracking that returns provider and shipment details without supplier costs.
- Preserves order owner, supplier owner, and settlement owner fields already present in the database.

The latest ledger includes 0153 and 0154, and live read-only checks corroborate their intended route/helper behavior. This work did not apply either migration; do not attribute the production state change to this session.

The administrator logs exposed a category-assignment failure (`23514`): a source product referenced a paused legacy category store while its platform product belonged to the central storefront. Migration 0154 preserves the helper's UUID signature while making it return the active canonical store and never create another category store. The latest read-only production check now returns the canonical store and shows the affected product under it. No new end-to-end publish action was executed after that observation.

## Validation

- PGlite applied 0151 and checked its presentation/translation function dependencies, signatures, ACLs, security-definer setting, and empty search path: passed.
- PGlite ran the existing local 0152 path followed by 0153: passed for central local, merchant, and mixed carts; supplier/driver order splitting; repricing; coupons; stock rollback and retry; idempotent checkout replay; supplier enqueueing; customer tracking; and driver acceptance for the ordinary merchant order.
- A separate PGlite run used read-only production function definitions captured on 2026-12-31 and applied 0153 against that baseline: passed the same routing and checkout cases. It also rejected manual assignment and a stale driver offer for a carrier order. The tracking RPC security and grants passed.
- The production-definition PGlite run also applied 0154 and called the actual category RPC against a paused legacy category store. It returned the canonical `local-products` store, updated the selected category section, and left the legacy store paused: passed.
- Matjark TypeScript, ESLint, and production build passed. Catalog-purchase unit tests passed (4/4).
- Earlier Control validation passed typecheck, lint, build, and local dropshipping tests (22/22). Driver code was unchanged during this routing change.
- Docker Desktop is unavailable. Supabase pgTAP (`supabase test db`) and the edited `global_dropshipping.test.sql` were not run. PGlite validates migration behavior, but it is not a full Supabase clone or a payment-provider integration test.

## Remaining production gate

The latest read-only observations show carrier routing and canonical category assignment in production, although this session did not apply them or exercise a live customer purchase. Do not claim full database unification: compare the complete 0142–0144 history and the actual 0152 deployment artifact, then run the migration chain and 131-assertion pgTAP file on a disposable database clone. No migration push, repair, reset, or production data write was performed here.

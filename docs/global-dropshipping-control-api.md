# Global dropshipping Control API

The customer storefront and Matjark-Control are deployed separately. Control can manage global suppliers, products, pricing rules, supplier purchases, and tracking through this storefront endpoint:

`/api/control/global-dropshipping`

Every request needs `Authorization: Bearer <Supabase access token>` from the signed-in Control user. Database functions and row-level security make the final permission decision. Browser requests are accepted only from the configured Control origin; server-to-server requests may omit `Origin` but still need a valid user token. Responses are private and not cached.

## Read the workspace

`GET /api/control/global-dropshipping` returns only sections the user can read. It never returns provider credentials or original supplier payloads. Internal supplier prices are returned only to catalog staff; payment allocations, collections, settlements, and ledger rows require the relevant order or payment permission. Catalog staff also receive warehouse inventory and movements, MOQ rules, manual shipping quotes, and negotiation records.

## Change a supplier or product

```json
{
  "action": "create_supplier",
  "provider_id": "alibaba",
  "display_name": "Supplier name",
  "external_supplier_id": "supplier-reference",
  "source_country": "CN",
  "public_profile_url": "https://supplier.example/profile"
}
```

```json
{
  "action": "create_product",
  "input": {
    "provider_id": "alibaba",
    "supplier_id": "00000000-0000-4000-8000-000000000000",
    "external_product_id": "product-reference",
    "name": { "ar": "اسم المنتج", "en": "Product name" },
    "description": { "ar": "وصف المنتج" },
    "images": [],
    "supplier_cost": "10.00",
    "international_shipping_cost": "2.00",
    "supplier_currency": "USD",
    "fx_rate": "50.00",
    "known_fees": "0",
    "stock_quantity": 1,
    "eta_days_min": 10,
    "eta_days_max": 25
  }
}
```

Product creation resolves the most specific active pricing rule for the supplier, category, provider, or global catalog and calculates the sale price on the server. Client-supplied `sale_price` and `margin_percent` values are ignored. If no rule matches, the API returns `price_rule_missing`; configure a rule first. Each variant can pass `source_cost_snapshot` with its own `supplier_cost`, `shipping`, `fx_rate`, and `known_fees`; omitted values use the product cost snapshot. `warehouse_id` can bind an imported product to a configured warehouse. The database validates product costs, images, supplier ownership, stock, delivery estimates, and loss approvals. The public item price excludes the separately charged international freight. Product import remains manual until an official provider capability is approved and implemented.

## Operations and checkout policy

The API accepts these additional actions: `set_cod_deposit_percent`, `upsert_warehouse`, `set_product_warehouse`, `adjust_inventory`, `upsert_moq_rule`, `create_shipping_quote`, `record_customs_status`, `create_negotiation`, `add_negotiation_message`, `record_negotiation_offer`, `record_collection`, and `record_settlement`.

Inventory adjustments require a unique idempotency key. MOQ rules are unique per target, and checkout applies variant, product, supplier, warehouse, provider, category, then global priority. Product and variant targets must belong to the global catalog. Configured warehouse stock is checked and decremented in the checkout transaction; inactive warehouses reject checkout, and stock is restored if the order is cancelled before supplier purchase. Child orders and fulfillment records keep supplier, origin, and warehouse groups distinct.

Shipping quotes are explicitly marked `manual`, `provider_api`, or `carrier_api`. The current API only creates manual quotes and requires a source reference, route, origin and destination, price, currency, duration, item snapshot, expiry, and optional evidence file. Checkout uses a matching unexpired quote for the exact items and route; otherwise it uses the saved supplier freight snapshot. No live shipping response is claimed.

Global COD charges the configured percentage of international freight before supplier purchase. The default is 50%. Goods, tax, and the remaining freight are due at delivery. Full electronic payment is due in full before purchase. Local orders keep the existing COD and local shipping rules. Each global order stores its own payment allocation and policy snapshot.

Customs events are entered through `record_customs_status` and appear in the shipment timeline. Collections and settlements are append-only and idempotent. Correcting a ledger record requires a separate reversal entry.

## Fulfillment and tracking actions

POST actions also retain `set_supplier_status`, `set_product_status`, `review_purchase`, `update_tracking`, `save_price_rule`, `save_provider_credential`, and `retry_job`. Each action's payload follows the RPC parameter names in the migration and is validated before the RPC call. Credential updates are encrypted on this server and there is no credential read operation.

Provider readiness comes from the provider registry. The supported identifiers are AliExpress, CJdropshipping, Alibaba, DSers, 1688, and Temu. Saving credentials does not enable a provider adapter or represent a successful connection. Provider capabilities remain disabled until a real, approved adapter passes an authenticated API test.

Database migrations 0109–0134 extend the shared 0108 core. Apply them only to an isolated database after reviewing the local migration history. This workspace does not apply them to production.

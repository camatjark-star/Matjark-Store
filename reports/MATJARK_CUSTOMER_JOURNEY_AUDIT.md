# Matjark Customer Journey Audit

**Audit date:** 2026-12-21

## Reviewed path

Product detail → price selection → add to cart → cart quantity/remove/coupon → checkout address/payment/receipt → server order RPC → order pages.

- Product options are displayed only when available and are rechecked by database logic when added/ordered.
- Cart updates/removal are scoped to the current user's cart; totals use current product/option pricing and coupon scope.
- Checkout data sources run in parallel. Address-specific delivery preview updates when the selected address changes; the order RPC remains authoritative.
- A synchronous UI in-flight ref prevents repeated clicks in the same add-to-cart and checkout form instance. Unknown checkout response state avoids an automatic retry.
- Cash and supported transfer methods remain represented; receipt upload is only used for transfer methods.

## Gaps

- No isolated real-backend customer purchase was run. Do not mark checkout or payment as backend-verified.
- Independent tabs/replayed requests can still require a server-enforced idempotency key; the current UI guard does not prove global duplicate prevention.
- The delivery migration is pending local pgTAP execution and has not been deployed.
- No browser journey verified coupon, receipt upload, payment reconciliation, or order detail against the changed checkout logic.

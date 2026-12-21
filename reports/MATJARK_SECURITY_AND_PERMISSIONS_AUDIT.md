# Matjark Security and Permissions Audit

**Audit date:** 2026-12-21

## Source review

- `src/proxy.ts` verifies claims for protected route families. `src/lib/auth.ts` keeps the request auth context in React request cache and checks active account, admin/vendor roles, and scoped staff permissions.
- Server Actions and APIs contain server-side role/ownership guards. Client-side UI state is not treated as authorization.
- The product image endpoint uses a publishable/anonymous key, validates product ID/image index, restricts URL origin and public `product-media` path, bounds image bytes, and preserves watermarking. The query remains subject to product RLS.
- Cart and checkout writes use authenticated Supabase/RPC paths. Cart ownership and server-side price/option validation remain in the database/RLS path; the add-to-cart duplicate guard is only a UX safeguard.
- No RLS or Storage policy was changed in this audit.

## Runtime test status

| Security scenario | Result |
| --- | --- |
| Merchant A cannot update Merchant B's product | Not run: isolated local Supabase unavailable |
| Merchant A cannot read Merchant B's order | Not run |
| Customer cannot access admin pages/actions | Not run |
| Staff cannot use ungranted permission | Not run |
| ID changes cannot cross account/store boundaries | Not run |
| Browser cannot set authoritative product/option price | Static path reviewed; RPC runtime test not run |
| Other-user cart item deletion is blocked | Static ownership path reviewed; RLS runtime test not run |
| Private image access is denied | No authenticated Storage/RLS runtime test available |

The environment check found a remote Supabase hostname and `MATJARK_RUN_LOCAL_E2E` was not enabled. No service key value was printed or copied into reports. No backend writes were attempted.

## Residual risks

- Passing source review is not proof of RLS behavior. Run the supplied pgTAP and Playwright security suites only against a verified isolated local project with test-only accounts.
- Checkout needs server-side idempotency verification across replay/concurrent requests.
- The new delivery SQL function must be run through local migration tests before release; it has not been applied to Production.

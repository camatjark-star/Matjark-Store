# Matjark Performance Audit

**Audit date:** 2026-12-21

## Measurement status

No before/after latency claim is made. There is no matched local run with the same build, device, browser, network, data, and cache state. Development and production-build results were not conflated. The configured browser test environment is remote Supabase and is not opted into local E2E, so it was not used for write tests or performance sampling.

| Metric | Result |
| --- | --- |
| TTFB / LCP / INP / CLS | Not measured in this run |
| Proxy/Auth/Supabase timing | Existing diagnostic instrumentation is present; no matched request logs collected |
| Image bytes/latency | Not measured against a controlled image fixture in a browser |
| Request count / transferred bytes | Not measured in a matched local browser session |
| Cold vs warm | Not measured |

## Code-path findings

- Product main image uses a responsive Next Image request to the watermarked route; the fullscreen view requests only the selected high-resolution image. Public thumbnail URLs remain responsive/lazy. This is a code-path expectation, not a measured improvement.
- The watermark Route Handler performs one RLS-constrained product image-list query and one Storage fetch per route invocation, then validates and watermarks the bytes. No shared cache for product authorization data was introduced.
- Related-product loading is already separated from main product output by Suspense and runs two bounded queries concurrently when a category exists.
- Notification list and unread count are parallel and scoped by the authenticated user ID; Realtime is used with polling fallback. The fallback/poll logic was left intact.
- The checkout preview now selects a quote by the chosen saved address. Final fee and order total continue to be calculated by the server RPC.

## Required next measurement

Run the same isolated dataset and machine/browser/network for cold and warm navigation through `/`, `/store`, product detail/gallery, cart, checkout, merchant product edit, and admin. Capture Navigation Timing, Web Vitals, browser request initiators/count/bytes, app timing logs, and Supabase request timings. Repeat after running the pending migration locally. Keep Development separate from `next build` + `next start`.

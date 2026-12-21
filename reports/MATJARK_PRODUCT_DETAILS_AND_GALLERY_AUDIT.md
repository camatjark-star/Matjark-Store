# Product Details and Gallery Audit

**Audit date:** 2026-12-21

## Product details

The product page loads its main product, vendor, and price options in the page query. Related items are loaded separately under Suspense, with bounded same-store and same-category queries in parallel. The current product is excluded and duplicate IDs are removed. This keeps related-item failure from blocking the main product.

The purchase component uses available options for display/selection, requires explicit choice when multiple prices are available, disables purchase when no valid option exists or the store/product is unavailable, and writes through Supabase so database validation remains authoritative. Internal stock quantity is not rendered to the customer.

## Gallery changes

- Added a fullscreen in-app viewer with object-contain display, image count, close/previous/next controls, thumbnail strip, zoom buttons and wheel zoom, touch swipe/pinch, keyboard shortcuts, RTL arrow mapping, safe-area spacing, background scroll lock, loading and failure states, focus trapping, and focus restoration.
- Reused the existing watermark API for high-resolution display. Public thumbnails use their own public image URL; fallback API requests use each photo's own index.
- The image endpoint's authorization/origin/bucket/size checks and watermarking are unchanged.

## Verification

- TypeScript, ESLint, localization tests, media tests, and pure unit tests passed.
- Added a Playwright test for opening, navigating, zooming, closing, and restoring focus. It was not executed because the environment is not an isolated local Supabase setup.
- No browser screenshots, mobile interaction recording, Storage failure run, or end-to-end image request count was captured.

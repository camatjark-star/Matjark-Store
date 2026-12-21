# MATJARK Google Maps Integration Report

**Date:** 2026-12-21  
**Scope:** Maps, delivery locations, route/ETA, address lookup, authorization, and runtime configuration.

## Summary

The application now has a server-side Google Maps provider boundary and working code paths for a lazy-loaded delivery map, pickup and drop-off points, driver GPS sharing, Routes API distance/ETA, optional address search, and reverse/forward geocoding. Existing order, address, vendor, and `delivery_tracking` structures were reused. No Supabase schema, RLS, or production changes were made.

The four Maps settings are now non-empty in `.env`; `.env.local` does not define them. A local Next.js development server loaded `.env` and started without a missing-Maps-configuration warning. Key values were not printed or copied into a client request. The integration was not exercised against Google because that would require a live route/address request and the available driver page is protected; no Google API request or customer data was used in this validation. Presence confirms configuration shape only, not key validity, API enablement, billing, or restrictions.

## Existing system findings

- `vendors` already stores store latitude and longitude; `addresses` already stores customer latitude and longitude.
- `orders` already stores `driver_id` and `address_id`.
- `delivery_tracking` already stores driver and order IDs, coordinates, heading, speed, and update time. Its existing RLS restricts reads to related parties and writes to the assigned driver or an administrator. No RLS policy was changed.
- The customer order page did not provide a delivery map, and there was no driver portal or admin control for assigning a driver. These paths have now been added.
- Customer addresses are private under existing RLS. The driver route reads the delivery address through the existing server-only service-role client, only after authenticating the driver and checking exact assignment. The service-role key is present in the local env files; its value was neither read nor printed.

## Implementation

### Provider and configuration

- Added `MapsProvider` contracts and a provider registry in `src/lib/maps/` so another provider can be added without changing callers.
- `src/instrumentation.ts` checks provider names and key presence on Node.js startup. It logs missing setting names only; it does not log values or prevent unrelated pages from loading.
- Browser code reads only `NEXT_PUBLIC_MAPS_PROVIDER` and `NEXT_PUBLIC_MAPS_API_KEY`. The server provider is marked `server-only` and reads `MAPS_PROVIDER` and `MAPS_SERVER_API_KEY`. A source scan found server-key references only in server-only files; the server key is not passed to client components or API responses.
- The public browser key is expected to be visible to browsers. Restrict it by HTTP referrer and Maps JavaScript API. Restrict the server key to Routes API, Places API (New), and Geocoding API, plus server application restrictions where the hosting setup supports them. Google’s [API key security guidance](https://developers.google.com/maps/api-security-best-practices) describes these restrictions.

### Maps and delivery flows

- `src/components/maps/delivery-tracking-map.tsx` loads Maps JavaScript only when the customer opens the tracking map or a driver opens an assigned order detail. Other routes do not mount the loader.
- The map renders markers for pickup, drop-off, and a fresh driver location. It fits a responsive map viewport for mobile and wider screens.
- The driver must explicitly press **بدء مشاركة موقعي** and grant browser location permission. Location is sent only while the assigned order is `out_for_delivery`; permission denial, unsupported location, timeout, and offline states show Arabic messages.
- Customers see tracking only on their own order while it is `out_for_delivery` and has an assigned driver. Supabase Realtime updates the driver marker under the existing `delivery_tracking` RLS policy.
- The driver portal lists only orders assigned to the signed-in driver. Admins with `orders.manage` can assign an active driver. Starting `out_for_delivery` through the merchant/admin actions now requires an assigned driver.
- New location writes update the most recent tracking row for that driver/order, inserting the first row when none exists. Existing tracking history is not deleted.
- Store coordinates can be set in the admin store editor from device location or entered manually. Customer address entry can use optional Places search or device location. Google-derived coordinates are not persisted; absent coordinates are geocoded transiently when a route is requested.

### Routes, Places, Geocoding, and request volume

- Routes API uses `computeRoutes` with driving mode, traffic-aware routing, Arabic locale, and a narrow field mask for distance, duration, and encoded polyline. See Google’s [computeRoutes documentation](https://developers.google.com/maps/documentation/routes/compute_route_directions).
- Places API (New) autocomplete is an explicit user action, not a request on every keystroke. It uses a session token; details are requested only after a suggestion is chosen. The suggestions include Google Maps attribution. See [Place Autocomplete](https://developers.google.com/maps/documentation/places/web-service/place-autocomplete) and [Place Details](https://developers.google.com/maps/documentation/places/web-service/place-details).
- Geocoding is requested only when the user asks to reverse-geocode device location or when an order route needs missing pickup/drop-off coordinates.
- Route responses are not persisted or shared. Client requests are coalesced while one request is in flight. A new route is requested after at least 600 m of driver movement and 60 seconds since the previous route; the server also applies a per-process rate limit. Google’s [Routes policies](https://developers.google.com/maps/documentation/routes/policies) restrict storage of most Routes results, so no shared result cache was added.
- Resolved pickup/drop-off coordinates may be retained in a process-local cache scoped to the authenticated user and order for 24 hours. The cache key is invalidated when source location fields change and the entry contains coordinates only, not address strings. This is below Google’s documented 30-calendar-day maximum for eligible latitude/longitude values; see [Geocoding API policies](https://developers.google.com/maps/documentation/geocoding/policies). Route polylines, distance, ETA, Places text, and geocoded addresses are not cached.
- Google calls have a 12-second timeout. API responses are marked private/no-store. Authenticated endpoints check same-origin requests, active accounts, order ownership or driver assignment, and admin permission where applicable.

## Files changed or added

- `.env.example` — documented the four Maps settings and key restrictions.
- `src/instrumentation.ts` — startup presence/configuration check.
- `src/lib/maps/config.ts`, `contracts.ts`, `server-provider.ts`, `providers/google-server.ts`, `authorization.ts`, `request-security.ts`, `google-js-loader.ts`, `polyline.ts` — provider, API calls, validation, and access controls.
- `src/lib/maps/location-cache.ts` — per-user/order temporary coordinate cache with source-change invalidation.
- `src/app/api/maps/orders/[id]/route/route.ts`, `src/app/api/maps/orders/[id]/location/route.ts`, `src/app/api/maps/places/autocomplete/route.ts`, `src/app/api/maps/places/details/route.ts`, `src/app/api/maps/geocode/route.ts` — protected Maps API routes.
- `src/components/maps/delivery-tracking-map.tsx`, `address-location-fields.tsx`, `store-location-fields.tsx` — map, address, and store-location UI.
- `src/app/driver/page.tsx`, `src/app/driver/orders/[id]/page.tsx`, `src/lib/auth.ts`, `src/app/account/page.tsx` — driver access and portal.
- `src/app/actions.ts`, `src/app/admin/orders/[id]/page.tsx`, `src/app/merchant/orders/[id]/page.tsx`, `src/app/orders/[id]/page.tsx`, `src/app/account/profile/page.tsx`, `src/components/admin/store-editor.tsx` — order assignment/status, tracking, address, and store-location integration.
- `src/app/[...informational]/page.tsx` — Arabic privacy/terms text for location and Maps use.
- `tests/maps-contracts.test.ts` — isolated checks for coordinate validation, polyline decoding, and access decisions.

`src/components/storefront/product-images-gallery.tsx` has a separate pre-existing local modification and was not changed for this Maps task.

## Validation results

| Check | Result |
|---|---|
| `npm run typecheck` | Passed |
| Targeted ESLint on changed Maps/order/account files | Passed |
| `npx tsx --test tests/maps-contracts.test.ts` | Passed: 4 tests, 0 failures |
| `git diff --check` | Passed |
| Server key source scan | Passed: no server-key reference in client-side files |
| Development startup | Passed at `127.0.0.1:3100`; `.env` loaded with no missing Maps configuration warning |
| `/login` HTTP render | Passed: 200 with sign-in UI marker |
| `/driver` unauthenticated | Passed security check: route is protected and redirects toward sign-in; authenticated driver UI was not available in this browser session |
| Google Maps API calls | Not run; key presence does not verify Google Cloud API enablement, restrictions, or billing |
| Browser/mobile map and permission tests | Not run; no authenticated test-driver session or test order was available |
| Live driver location, Realtime, route, distance, and ETA | Not run against Supabase/Google |
| Production | Not modified |

The unit checks cover pure validation and authorization decisions. They do not prove live RLS, Google billing/API enablement, browser permissions, Realtime delivery, or real road routing.

## Required services and release checks

Enable these Google services in the intended Google Cloud project:

1. Maps JavaScript API.
2. Routes API.
3. Places API (New).
4. Geocoding API.

The four Maps settings are present in `.env` for the local development runtime:

```env
NEXT_PUBLIC_MAPS_PROVIDER=google
NEXT_PUBLIC_MAPS_API_KEY=<browser-restricted-key>
MAPS_PROVIDER=google
MAPS_SERVER_API_KEY=<server-restricted-key>
```

The driver needs the existing server-only `SUPABASE_SERVICE_ROLE_KEY` configuration to read a customer’s private destination after assignment authorization. That setting exists locally, but the key value was not exposed or used in a live request. Never put it in a `NEXT_PUBLIC_*` variable.

After setting Maps keys, validate in an isolated development/test Supabase environment with test accounts and test orders:

- Open customer order tracking on a phone and desktop; confirm the map appears only after the customer opens it.
- Assign an active driver, move the order to `out_for_delivery`, grant/deny device location, and confirm the marker updates through Realtime.
- Check pickup, drop-off, road polyline, distance, and ETA.
- Confirm a different driver and a different customer cannot access the order route or tracking data.
- Disable network or a required Google API and confirm Arabic failure messages and retry behavior.
- Inspect browser requests to verify only the restricted public Maps key appears in the Maps JavaScript URL and no server key is returned.

## Remaining limitations

- Live Google API validation remains open: keys are present in `.env`, but their validity, Google Cloud API enablement, key restrictions, and billing were not tested.
- A test-driver account and non-production assigned order are needed to verify the authenticated driver map, permission denial, live location, and customer tracking without using real customer data.
- The Maps rate limiter is process-local. It reduces duplicate calls within one Node.js process but is not a distributed quota control across multiple server instances.
- No before/after latency measurements are claimed. No live Routes API or Supabase traffic was generated for this report.
- Google Cloud key application/API restrictions and billing status cannot be verified without access to the intended Cloud project.
- Places Details text is shown in the address form and can be submitted as the customer’s shipping address. Review that storage/use against the project’s applicable Google Maps Platform agreement before production activation; Google’s general policy restricts storing Google Maps content beyond specified exceptions. The implementation does not persist the Places coordinates.


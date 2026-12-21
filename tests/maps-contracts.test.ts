import assert from "node:assert/strict";
import test from "node:test";
import { isValidCoordinates } from "../src/lib/maps/contracts";
import { canAccessMapsOrder } from "../src/lib/maps/authorization";
import { decodeEncodedPolyline } from "../src/lib/maps/polyline";

test("coordinate validation accepts bounded geographic coordinates", () => {
  assert.equal(isValidCoordinates({ latitude: 30.0444, longitude: 31.2357 }), true);
  assert.equal(isValidCoordinates({ latitude: -90, longitude: 180 }), true);
});

test("coordinate validation rejects missing, non-finite, and out-of-range values", () => {
  assert.equal(isValidCoordinates(null), false);
  assert.equal(isValidCoordinates({ latitude: "30", longitude: 31 }), false);
  assert.equal(isValidCoordinates({ latitude: Number.NaN, longitude: 31 }), false);
  assert.equal(isValidCoordinates({ latitude: 90.1, longitude: 31 }), false);
  assert.equal(isValidCoordinates({ latitude: 30, longitude: -180.1 }), false);
});

test("Google encoded route polylines decode to their geographic points", () => {
  const points = decodeEncodedPolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@");
  assert.deepEqual(points, [
    { lat: 38.5, lng: -120.2 },
    { lat: 40.7, lng: -120.95 },
    { lat: 43.252, lng: -126.453 },
  ]);
});

test("tracking authorization is limited to the customer, assigned driver, and permitted admins", () => {
  const shared = { customerId: "customer-a", driverId: "driver-a" };
  assert.equal(canAccessMapsOrder({ userId: "customer-a", role: "customer", ...shared, adminPermission: false }), true);
  assert.equal(canAccessMapsOrder({ userId: "driver-a", role: "driver", ...shared, adminPermission: false }), true);
  assert.equal(canAccessMapsOrder({ userId: "driver-b", role: "driver", ...shared, adminPermission: false }), false);
  assert.equal(canAccessMapsOrder({ userId: "customer-b", role: "customer", ...shared, adminPermission: false }), false);
  assert.equal(canAccessMapsOrder({ userId: "admin-a", role: "admin", ...shared, adminPermission: false }), false);
  assert.equal(canAccessMapsOrder({ userId: "admin-a", role: "admin", ...shared, adminPermission: true }), true);
  assert.equal(canAccessMapsOrder({ userId: "owner-a", role: "super_admin", ...shared, adminPermission: false }), true);
});


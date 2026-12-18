import test from "node:test";
import assert from "node:assert/strict";
import { formatBannerDateTime, parseBannerDateTime, parseUpdatedBannerDateTime } from "../src/lib/banner-datetime";

test("parses banner form times using the browser timezone offset", () => {
  const parsed = parseBannerDateTime("2026-12-18T04:05", -120);
  assert.equal(parsed?.toISOString(), "2026-12-18T02:05:00.000Z");
});

test("formats stored banner times back to the browser's local time", () => {
  assert.equal(formatBannerDateTime("2026-12-18T02:05:00.000Z", -120), "2026-12-18T04:05");
});

test("keeps unchanged schedules intact and converts edited local times", () => {
  const original = "2026-12-18T04:05:00.000Z";
  assert.equal(parseUpdatedBannerDateTime("2026-12-18T06:05", original, -120)?.toISOString(), original);
  assert.equal(parseUpdatedBannerDateTime("2026-12-18T05:03", original, -120)?.toISOString(), "2026-12-18T03:03:00.000Z");
});

test("rejects invalid timezone offsets and preserves empty schedule fields", () => {
  assert.ok(Number.isNaN(parseBannerDateTime("2026-12-18T04:05", 900)?.getTime()));
  assert.equal(parseBannerDateTime("", -120), null);
});

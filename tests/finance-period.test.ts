import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveFinancePeriod } from "@/lib/finance-period";

test("finance periods use Cairo calendar boundaries and include the selected final date", () => {
  const now = new Date("2026-01-15T12:00:00.000Z");
  const today = resolveFinancePeriod({ period: "today" }, now);
  assert.equal(today?.fromDate, "2026-01-15");
  assert.equal(today?.toDate, "2026-01-15");
  assert.equal(today?.from, "2026-01-14T22:00:00.000Z");
  assert.equal(today?.to, "2026-01-15T22:00:00.000Z");

  const last7 = resolveFinancePeriod({ period: "last7" }, now);
  assert.equal(last7?.fromDate, "2026-01-09");
  assert.equal(last7?.toDate, "2026-01-15");
});

test("custom periods reject malformed, impossible, and reversed dates", () => {
  assert.equal(resolveFinancePeriod({ period: "unknown" }), null);
  assert.equal(resolveFinancePeriod({ period: "custom", from: "2026-02-30", to: "2026-03-01" }), null);
  assert.equal(resolveFinancePeriod({ period: "custom", from: "2026-03-02", to: "2026-03-01" }), null);
  assert.equal(resolveFinancePeriod({ period: "custom", from: "2026-03-01", to: "2026-03-02" })?.toDate, "2026-03-02");
});

test("previous month period crosses year boundaries correctly", () => {
  const period = resolveFinancePeriod({ period: "previous_month" }, new Date("2026-01-15T12:00:00.000Z"));
  assert.equal(period?.fromDate, "2025-12-01");
  assert.equal(period?.toDate, "2025-12-31");
});

import assert from "node:assert/strict";
import test from "node:test";
import { buildRealtimeChannelKey } from "../src/lib/supabase/realtime";

test("Realtime keys isolate projects, identities, tables, events, and filters", () => {
  const base = {
    projectScope: "https://project-a.supabase.co",
    identity: "vendor:vendor-a",
    table: "orders" as const,
    event: "*" as const,
    filter: "vendor_id=eq.vendor-a",
  };
  const key = buildRealtimeChannelKey(base);
  assert.notEqual(key, buildRealtimeChannelKey({ ...base, identity: "vendor:vendor-b", filter: "vendor_id=eq.vendor-b" }));
  assert.notEqual(key, buildRealtimeChannelKey({ ...base, projectScope: "https://project-b.supabase.co" }));
  assert.notEqual(key, buildRealtimeChannelKey({ ...base, table: "notifications" }));
  assert.notEqual(key, buildRealtimeChannelKey({ ...base, event: "INSERT" }));
  assert.notEqual(key, buildRealtimeChannelKey({ ...base, filter: "vendor_id=eq.vendor-c" }));
});

test("Realtime key is deterministic for the same subscription", () => {
  const input = {
    projectScope: "https://project-a.supabase.co",
    identity: "user:user-a",
    table: "notifications" as const,
    event: "*" as const,
    filter: "user_id=eq.user-a",
  };
  assert.equal(buildRealtimeChannelKey(input), buildRealtimeChannelKey(input));
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

function localConfig() {
  if (process.env.MATJARK_RUN_LOCAL_E2E !== "1") throw new Error("Campaign tests require MATJARK_RUN_LOCAL_E2E=1.");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const parsed = new URL(url);
  if (!["localhost", "127.0.0.1", "::1"].includes(parsed.hostname) || parsed.port !== "54321") throw new Error("Campaign tests require isolated Supabase localhost:54321.");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "";
  if (!serviceKey || !publishableKey) throw new Error("Local Supabase service and publishable keys are required.");
  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  return { url, publishableKey, admin };
}

test("opt-in notification campaigns schedule, dispatch once, and reject unsafe links", async () => {
  const { url, publishableKey, admin } = localConfig();
  const prefix = randomUUID();
  const password = `Matjark-${randomUUID()}!`;
  async function createUser(name: string, role: "customer" | "admin") {
    const email = `campaign-${name}-${prefix}@example.test`;
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    assert.ifError(error);
    const id = data.user.id;
    assert.ifError((await admin.from("profiles").update({ role, staff_permissions_enforced: role === "admin" }).eq("id", id)).error);
    return { id, email };
  }

  const optedIn = await createUser("opted-in", "customer");
  const optedOut = await createUser("opted-out", "customer");
  const staff = await createUser("staff", "admin");
  assert.ifError((await admin.from("staff_permission_grants").insert({ profile_id: staff.id, permission_key: "notifications.manage" })).error);
  assert.ifError((await admin.from("notification_preferences").insert([
    { user_id: optedIn.id, category: "marketing_offers", marketing_consent: true, push_enabled: false },
    { user_id: optedOut.id, category: "marketing_offers", marketing_consent: false, push_enabled: true },
  ])).error);

  const client = createClient(url, publishableKey, { auth: { autoRefreshToken: false, persistSession: false } });
  assert.ifError((await client.auth.signInWithPassword({ email: staff.email, password })).error);
  const startsAt = new Date(Date.now() + 60 * 60_000).toISOString();
  const endsAt = new Date(Date.now() + 2 * 60 * 60_000).toISOString();
  const { data: created, error: createError } = await client.rpc("create_notification_campaign", {
    p_title: `Scheduled offer ${prefix}`,
    p_body: "An offer for consenting customers.",
    p_image_url: "/images/offer.jpg",
    p_href: "/store?campaign=welcome",
    p_starts_at: startsAt,
    p_ends_at: endsAt,
  });
  assert.ifError(createError);
  const campaign = Array.isArray(created) ? created[0] : created;
  assert.ok(campaign?.campaign_id);
  assert.equal(campaign.status, "scheduled");
  assert.equal(campaign.recipient_count, 0);
  assert.ifError((await client.rpc("create_notification_campaign", {
    p_title: "Unsafe destination", p_body: "Reject this link", p_href: "//external.example",
  })).error ? null : new Error("Unsafe campaign destination was accepted"));

  assert.ifError((await admin.from("notification_campaigns").update({ starts_at: new Date(Date.now() - 1_000).toISOString() }).eq("id", campaign.campaign_id)).error);
  const { data: firstRun, error: firstError } = await admin.rpc("dispatch_notification_campaigns", { p_limit: 50 });
  assert.ifError(firstError);
  assert.equal(firstRun, 1);
  const { data: campaignRow, error: campaignError } = await admin.from("notification_campaigns").select("status,recipient_count").eq("id", campaign.campaign_id).single();
  assert.ifError(campaignError);
  assert.equal(campaignRow.status, "sent");
  assert.equal(campaignRow.recipient_count, 1);
  const { data: inAppRows, error: inboxError } = await admin.from("notifications").select("id,user_id,data,category").eq("data->>campaign_id", campaign.campaign_id);
  assert.ifError(inboxError);
  assert.equal(inAppRows?.length, 1);
  assert.equal(inAppRows?.[0].user_id, optedIn.id);
  assert.equal(inAppRows?.[0].category, "marketing_offers");
  assert.equal((inAppRows?.[0].data as Record<string, unknown>).image_url, "/images/offer.jpg");
  const { data: secondRun, error: secondError } = await admin.rpc("dispatch_notification_campaigns", { p_limit: 50 });
  assert.ifError(secondError);
  assert.equal(secondRun, 0);
  const { count, error: countError } = await admin.from("notifications").select("id", { count: "exact", head: true }).eq("data->>campaign_id", campaign.campaign_id);
  assert.ifError(countError);
  assert.equal(count, 1);
});

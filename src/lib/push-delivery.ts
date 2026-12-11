import type { SupabaseClient } from "@supabase/supabase-js";

type PayloadMap = Record<string, string>;
type Subscription = { id: string; endpoint: string; p256dh: string; auth: string };
type QueueItem = { id: number; notification_id: string; user_id: string; attempts: number };
type Notification = { title: PayloadMap; body: PayloadMap; data: Record<string, unknown> | null; category?: string };
type Attempt = { subscription_id: string; status: string; attempts: number };
type Sender = (subscription: { endpoint: string; keys: { p256dh: string; auth: string } }, payload: string) => Promise<unknown>;

function localize(value: PayloadMap | null | undefined, fallback: string) {
  if (!value) return fallback;
  return value.ar || value.en || fallback;
}

function notificationHref(data: Record<string, unknown> | null) {
  const href = data?.href;
  return typeof href === "string" && href.startsWith("/") && !href.startsWith("//")
    ? href
    : "/account/notifications";
}

export async function dispatchPushBatch(admin: SupabaseClient, send: Sender, limit = 50) {
  const { error: cleanupError } = await admin.from("web_push_subscriptions")
    .delete().lt("expiration_time", new Date().toISOString());
  const { data: batch, error } = await admin.rpc("claim_push_delivery_batch", { p_limit: limit });
  if (error) throw new Error("Push outbox claim failed");

  let delivered = 0;
  let skipped = 0;
  let retried = 0;
  let expired = 0;
  for (const item of (batch || []) as QueueItem[]) {
    const [{ data: notification }, { data: subscriptions }, { data: attempts }] = await Promise.all([
      admin.from("notifications").select("title,body,data,category").eq("id", item.notification_id).maybeSingle(),
      admin.from("web_push_subscriptions").select("id,endpoint,p256dh,auth,expiration_time").eq("user_id", item.user_id),
      admin.from("push_delivery_attempts").select("subscription_id,status,attempts").eq("notification_id", item.notification_id),
    ]);

    const category = (notification as Notification | null)?.category || "general";
    const { data: preferences } = await admin.from("notification_preferences")
      .select("push_enabled,marketing_consent").eq("user_id", item.user_id).eq("category", category).maybeSingle();
    const pref = preferences as { push_enabled?: boolean; marketing_consent?: boolean } | null;
    const isMarketing = category === "marketing_offers";
    if (!notification || (pref && pref.push_enabled === false) || (isMarketing && !pref?.marketing_consent)) {
      const status = notification ? "skipped" : "dead";
      await admin.from("push_delivery_outbox").update({ status, locked_at: null, last_error: notification ? null : "Notification was removed" }).eq("id", item.id);
      if (status === "skipped") skipped++;
      continue;
    }
    const activeSubscriptions = (subscriptions || []) as Subscription[];
    if (!activeSubscriptions.length) {
      await admin.from("push_delivery_outbox").update({ status: "skipped", locked_at: null, last_error: null }).eq("id", item.id);
      skipped++;
      continue;
    }

    const row = notification as Notification;
    const data = row.data && typeof row.data === "object" ? row.data : {};
    const payload = JSON.stringify({
      title: localize(row.title, "متجرك"),
      body: localize(row.body, "لديك إشعار جديد."),
      url: notificationHref(data),
      image: typeof data.image_url === "string" && (data.image_url.startsWith("/") && !data.image_url.startsWith("//") || data.image_url.startsWith("https://")) ? data.image_url : undefined,
      notificationId: item.notification_id,
    });
    const previousAttempts = (attempts || []) as Attempt[];
    let hasRetryableFailure = false;
    let hadSuccessfulDevice = previousAttempts.some((attempt) => attempt.status === "delivered");
    let expiredThisNotification = 0;
    for (const sub of activeSubscriptions) {
      const previous = previousAttempts.find((attempt) => attempt.subscription_id === sub.id);
      if (previous?.status === "delivered" || previous?.status === "expired") continue;
      try {
        await send({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload);
        const now = new Date().toISOString();
        await Promise.all([
          admin.from("web_push_subscriptions").update({ last_success_at: now }).eq("id", sub.id),
          admin.from("push_delivery_attempts").upsert({ notification_id: item.notification_id, subscription_id: sub.id, status: "delivered", attempts: (previous as Attempt & { attempts?: number } | undefined)?.attempts ?? 0, delivered_at: now, last_error: null, updated_at: now }, { onConflict: "notification_id,subscription_id" }),
        ]);
        hadSuccessfulDevice = true;
      } catch (cause) {
        const status = (cause as { statusCode?: number }).statusCode;
        const message = cause instanceof Error ? cause.message.slice(0, 500) : "Push provider error";
        if (status === 404 || status === 410) {
          await Promise.all([
            admin.from("web_push_subscriptions").delete().eq("id", sub.id),
            admin.from("push_delivery_attempts").upsert({ notification_id: item.notification_id, subscription_id: sub.id, status: "expired", attempts: 1, last_error: null, updated_at: new Date().toISOString() }, { onConflict: "notification_id,subscription_id" }),
          ]);
          expired++;
          expiredThisNotification++;
        } else {
          hasRetryableFailure = true;
          await admin.from("push_delivery_attempts").upsert({ notification_id: item.notification_id, subscription_id: sub.id, status: "failed", attempts: ((previous as Attempt & { attempts?: number } | undefined)?.attempts || 0) + 1, last_error: message, updated_at: new Date().toISOString() }, { onConflict: "notification_id,subscription_id" });
        }
      }
    }
    if (hasRetryableFailure) {
      const dead = item.attempts >= 6;
      const delayMinutes = Math.min(60, 2 ** Math.min(item.attempts, 6));
      const failedAttempt = (await admin.from("push_delivery_attempts").select("last_error").eq("notification_id", item.notification_id).eq("status", "failed").order("updated_at", { ascending: false }).limit(1).maybeSingle()).data;
      await admin.from("push_delivery_outbox").update({ status: dead ? "dead" : "pending", locked_at: null, next_attempt_at: new Date(Date.now() + delayMinutes * 60_000).toISOString(), last_error: failedAttempt?.last_error || "Push delivery failed" }).eq("id", item.id);
      if (!dead) retried++;
    } else if (!hadSuccessfulDevice && expiredThisNotification > 0) {
      await admin.from("push_delivery_outbox").update({ status: "dead", locked_at: null, last_error: "All push subscriptions expired" }).eq("id", item.id);
    } else {
      await admin.from("push_delivery_outbox").update({ status: "delivered", delivered_at: new Date().toISOString(), locked_at: null, last_error: null }).eq("id", item.id);
      delivered++;
    }
  }
  return { claimed: (batch || []).length, delivered, skipped, retried, expired, cleanup_ok: !cleanupError };
}

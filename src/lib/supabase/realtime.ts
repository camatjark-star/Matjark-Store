import { createClient } from "@/lib/supabase/browser";
import type { RealtimeChannel, RealtimePostgresChangesPayload } from "@supabase/supabase-js";

type PostgresChangeCallback = (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => void;
type ChannelStatus = "SUBSCRIBED" | "TIMED_OUT" | "CLOSED" | "CHANNEL_ERROR";

type ManagedChannel = {
  channel: RealtimeChannel;
  callbacks: Set<PostgresChangeCallback>;
  statusCallbacks: Set<(status: ChannelStatus) => void>;
  refCount: number;
};

const channels = new Map<string, ManagedChannel>();

export function buildRealtimeChannelKey({
  projectScope,
  identity,
  table,
  event,
  filter,
}: {
  projectScope: string;
  identity: string;
  table: "notifications" | "orders";
  event: "*" | "INSERT" | "UPDATE" | "DELETE";
  filter: string;
}) {
  return [projectScope, identity, table, event, filter].join("|");
}

function getProjectScope() {
  return process.env.NEXT_PUBLIC_SUPABASE_URL
    || process.env.SUPABASE_URL
    || "unknown-project";
}

export function subscribeToRealtimeTable({
  table,
  filter,
  event = "*",
  callback,
  onStatus,
  identity,
}: {
  table: "notifications" | "orders";
  filter: string;
  event?: "*" | "INSERT" | "UPDATE" | "DELETE";
  callback: PostgresChangeCallback;
  onStatus?: (status: ChannelStatus) => void;
  identity: string;
}) {
  const key = buildRealtimeChannelKey({
    projectScope: getProjectScope(),
    identity,
    table,
    event,
    filter,
  });
  let managed = channels.get(key);

  if (!managed) {
    const db = createClient();
    const channel = db.channel(`matjark:${key}`);
    const callbacks = new Set<PostgresChangeCallback>();
    const statusCallbacks = new Set<(status: ChannelStatus) => void>();
    managed = { channel, callbacks, statusCallbacks, refCount: 0 };
    channels.set(key, managed);

    channel.on("postgres_changes", { event, schema: "public", table, filter }, (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
      managed?.callbacks.forEach((subscriber) => subscriber(payload));
    });
    channel.subscribe((status: ChannelStatus) => {
      managed?.statusCallbacks.forEach((subscriber) => subscriber(status as ChannelStatus));
    });
  }

  managed.refCount += 1;
  managed.callbacks.add(callback);
  if (onStatus) managed.statusCallbacks.add(onStatus);

  let active = true;
  return () => {
    if (!active) return;
    active = false;
    managed?.callbacks.delete(callback);
    if (onStatus) managed?.statusCallbacks.delete(onStatus);
    if (!managed) return;
    managed.refCount -= 1;
    if (managed.refCount <= 0) {
      channels.delete(key);
      void managed.channel.unsubscribe();
    }
  };
}

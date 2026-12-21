import "server-only";
import { createHash } from "node:crypto";
import type { Coordinates } from "@/lib/maps/contracts";

type ResolvedLocations = { pickup: Coordinates | null; dropoff: Coordinates | null };
type Entry = { sourceSignature: string; value: ResolvedLocations; expiresAt: number };

const entries = new Map<string, Entry>();
const ttlMs = 24 * 60 * 60 * 1000;
const maxEntries = 500;

function signature(source: unknown) {
  return createHash("sha256").update(JSON.stringify(source)).digest("hex");
}

function clone(value: ResolvedLocations): ResolvedLocations {
  return {
    pickup: value.pickup ? { ...value.pickup } : null,
    dropoff: value.dropoff ? { ...value.dropoff } : null,
  };
}

export function getCachedOrderLocations(userId: string, orderId: string, source: unknown): ResolvedLocations | null {
  const key = `${userId}:${orderId}`;
  const entry = entries.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now() || entry.sourceSignature !== signature(source)) {
    entries.delete(key);
    return null;
  }
  return clone(entry.value);
}

export function cacheOrderLocations(userId: string, orderId: string, source: unknown, value: ResolvedLocations) {
  if (!value.pickup && !value.dropoff) return;
  const now = Date.now();
  for (const [key, entry] of entries) if (entry.expiresAt <= now) entries.delete(key);
  const key = `${userId}:${orderId}`;
  entries.delete(key);
  entries.set(key, { sourceSignature: signature(source), value: clone(value), expiresAt: now + ttlMs });
  while (entries.size > maxEntries) entries.delete(entries.keys().next().value as string);
}

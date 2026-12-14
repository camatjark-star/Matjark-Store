import { createHash } from "node:crypto";

export const CLEANABLE_IMAGE_BUCKETS = new Set(["store-media", "product-media"]);
export const PROTECTED_BUCKETS = new Set([
  "avatars", "invoices", "vendor-documents", "payment-receipts",
  "support-attachments", "invoice-archives", "used-listings",
]);
export const MIN_ORPHAN_AGE_DAYS = 90;

export function collectStorageReferences(value, projectUrl, bucketHint, output = new Set()) {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return output;
    try {
      const url = new URL(trimmed);
      if (url.origin !== new URL(projectUrl).origin) return output;
      const match = url.pathname.match(/^\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/(.+)$/);
      if (match) output.add(`${decodeURIComponent(match[1])}/${decodeURIComponent(match[2])}`);
      return output;
    } catch { /* Storage keys may be stored as raw paths in legacy columns. */ }
    if (bucketHint && !trimmed.includes(":") && !trimmed.startsWith("/") && !trimmed.includes("\\")) {
      output.add(`${bucketHint}/${trimmed.split("?")[0].split("#")[0]}`);
    }
    return output;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStorageReferences(item, projectUrl, bucketHint, output);
  } else if (value && typeof value === "object") {
    for (const item of Object.values(value)) collectStorageReferences(item, projectUrl, bucketHint, output);
  }
  return output;
}

export function sha256(bytes) { return createHash("sha256").update(bytes).digest("hex"); }

export function isSafeOrphanCandidate(object, referencedKeys, now = Date.now()) {
  if (!CLEANABLE_IMAGE_BUCKETS.has(object.bucket) || !object.id) return false;
  if (referencedKeys.has(`${object.bucket}/${object.name}`)) return false;
  if (!String(object.metadata?.mimetype ?? object.metadata?.contentType ?? "").startsWith("image/")) return false;
  const created = Date.parse(object.created_at ?? "");
  return Number.isFinite(created) && created <= now - MIN_ORPHAN_AGE_DAYS * 24 * 60 * 60 * 1000;
}

export function duplicateGroups(objects) {
  const groups = new Map();
  for (const object of objects) {
    if (!object.sha256) continue;
    const entries = groups.get(object.sha256) ?? [];
    entries.push({ bucket: object.bucket, name: object.name, referenced: object.referenced, bytes: object.bytes });
    groups.set(object.sha256, entries);
  }
  return [...groups].filter(([, files]) => files.length > 1).map(([sha, files]) => ({ sha256: sha, files }));
}

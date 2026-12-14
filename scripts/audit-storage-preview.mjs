import { writeFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import {
  CLEANABLE_IMAGE_BUCKETS, PROTECTED_BUCKETS, collectStorageReferences,
  duplicateGroups, isSafeOrphanCandidate, sha256,
} from "./storage-audit-core.mjs";

const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const allowLocal = process.env.MATJARK_STORAGE_AUDIT_ALLOW_LOCAL === "1";
const parsedProject = projectUrl ? new URL(projectUrl) : null;
if (!allowLocal || !parsedProject || !["127.0.0.1", "localhost", "::1"].includes(parsedProject.hostname) || !serviceKey) {
  throw new Error("Storage audit requires MATJARK_STORAGE_AUDIT_ALLOW_LOCAL=1 and a local Supabase URL/service key.");
}

const args = process.argv.slice(2);
const applyIndex = args.indexOf("--apply");
const applyManifest = applyIndex >= 0 ? args[applyIndex + 1] : null;
if (applyIndex >= 0 && (!applyManifest || process.env.MATJARK_STORAGE_AUDIT_CONFIRM !== "DELETE_REVIEWED_LOCAL_MEDIA")) {
  throw new Error("Apply requires --apply <reviewed-preview.json> and MATJARK_STORAGE_AUDIT_CONFIRM=DELETE_REVIEWED_LOCAL_MEDIA.");
}

const db = createClient(projectUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
const referenceQueries = [
  ["profiles", "avatar_url", "avatars"],
  ["products", "images", "product-media"],
  ["vendors", "logo_url,banner_url", "store-media"],
  ["merchant_applications", "logo_url,cover_url,documents", "store-media"],
  ["banners", "image_desktop,image_mobile", "store-media"],
  ["categories", "image_url", "store-media"],
  ["notification_campaigns", "image_url", "store-media"],
  ["notifications", "data", "store-media"],
  ["reports", "payload", "store-media"],
  ["audit_logs", "metadata", "store-media"],
  ["app_settings", "value", "store-media"],
  ["used_listing_images", "storage_path", "used-listings"],
  ["support_messages", "attachment_path", "support-attachments"],
  ["payments", "receipt_path", "payment-receipts"],
  ["invoices", "pdf_storage_path,pdf_url", "invoice-archives"],
];

async function readAllRows(table, columns) {
  const rows = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await db.from(table).select(columns).range(from, from + 499);
    if (error) throw new Error(`Cannot safely audit ${table}.${columns}: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < 500) break;
    if (rows.length > 250_000) throw new Error(`Reference scan limit exceeded for ${table}; no cleanup was attempted.`);
  }
  return rows;
}

const referenced = new Set();
const referenceCounts = {};
for (const [table, columns, bucketHint] of referenceQueries) {
  const rows = await readAllRows(table, columns);
  let count = 0;
  for (const row of rows) {
    const keys = collectStorageReferences(row, projectUrl, bucketHint);
    for (const key of keys) { if (!referenced.has(key)) count++; referenced.add(key); }
  }
  referenceCounts[table] = { rows: rows.length, distinctStorageReferences: count };
}

const { data: buckets, error: bucketError } = await db.storage.listBuckets();
if (bucketError) throw new Error(`Cannot list storage buckets: ${bucketError.message}`);
const objects = [];
const MAX_OBJECTS = 20_000;

async function listFolder(bucket, prefix = "", visited = new Set()) {
  if (visited.has(prefix)) return;
  visited.add(prefix);
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await db.storage.from(bucket).list(prefix, { limit: 100, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`Cannot safely list ${bucket}/${prefix}: ${error.message}`);
    for (const entry of data ?? []) {
      const name = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.id) {
        objects.push({ bucket, name, id: entry.id, created_at: entry.created_at ?? null, metadata: entry.metadata ?? {}, bytes: Number(entry.metadata?.size ?? 0) });
        if (objects.length > MAX_OBJECTS) throw new Error("Storage scan exceeded 20,000 objects; no cleanup was attempted.");
      } else await listFolder(bucket, name, visited);
    }
    if (!data || data.length < 100) break;
  }
}

for (const bucket of buckets ?? []) await listFolder(bucket.name);

for (const object of objects) {
  object.referenced = referenced.has(`${object.bucket}/${object.name}`);
  if (object.bytes > 20 * 1024 * 1024) continue;
  const { data, error } = await db.storage.from(object.bucket).download(object.name);
  if (error) throw new Error(`Cannot verify object hash ${object.bucket}/${object.name}: ${error.message}`);
  object.sha256 = sha256(Buffer.from(await data.arrayBuffer()));
}

const now = Date.now();
const candidates = objects.filter(object => isSafeOrphanCandidate(object, referenced, now)).map(({ bucket, name, id, created_at, bytes, metadata }) => ({
  bucket, name, id, created_at, bytes, mime: metadata.mimetype ?? metadata.contentType ?? null,
}));
const bucketSummary = (buckets ?? []).map(bucket => {
  const files = objects.filter(object => object.bucket === bucket.name);
  return { name: bucket.name, public: bucket.public, objects: files.length, bytes: files.reduce((sum, object) => sum + object.bytes, 0), cleanupPolicy: CLEANABLE_IMAGE_BUCKETS.has(bucket.name) ? "image-only, 90+ days, no database references" : PROTECTED_BUCKETS.has(bucket.name) ? "protected; never auto-delete" : "unknown; never auto-delete" };
});
const report = {
  generatedAt: new Date(now).toISOString(),
  projectOrigin: parsedProject.origin,
  mode: applyManifest ? "apply-reviewed-local-preview" : "preview-only",
  bucketSummary,
  referenceCounts,
  objectCount: objects.length,
  duplicateGroups: duplicateGroups(objects),
  candidates,
};

if (applyManifest) {
  const prior = JSON.parse(await (await import("node:fs/promises")).readFile(applyManifest, "utf8"));
  if (prior.projectOrigin !== parsedProject.origin || !Array.isArray(prior.candidates) || prior.candidates.length > 10) throw new Error("Preview does not match this local project or exceeds the 10-file batch limit.");
  const current = new Map(candidates.map(candidate => [`${candidate.bucket}/${candidate.name}/${candidate.id}`, candidate]));
  const approved = prior.candidates.map(item => current.get(`${item.bucket}/${item.name}/${item.id}`));
  if (!approved.length || approved.some(item => !item)) throw new Error("One or more previewed files are no longer verified safe; no files were deleted.");
  for (const bucket of new Set(approved.map(item => item.bucket))) {
    const { error } = await db.storage.from(bucket).remove(approved.filter(item => item.bucket === bucket).map(item => item.name));
    if (error) throw new Error(`Delete failed in ${bucket}: ${error.message}`);
  }
  report.deletedCount = approved.length;
  report.deletedPaths = approved.map(item => `${item.bucket}/${item.name}`);
}

const outputIndex = args.indexOf("--output");
if (outputIndex >= 0) {
  const outputPath = args[outputIndex + 1];
  if (!outputPath) throw new Error("--output requires a path.");
  await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`, { flag: "wx" });
  console.log(`Storage preview written; buckets=${bucketSummary.length}, objects=${objects.length}, candidates=${candidates.length}, duplicateGroups=${report.duplicateGroups.length}.`);
} else console.log(JSON.stringify(report, null, 2));

import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { MAX_UPLOAD_IMAGE_BYTES, optimizeUploadedImage, validateUploadedImage } from "@/lib/media/validate-image";
import { getSupabaseFetchSnapshot, logServerPerformance } from "@/lib/performance-diagnostics";

export const runtime = "nodejs";

type Purpose = "store-logo" | "store-cover" | "banner" | "notification" | "payment-qr" | "merchant-product" | "admin-product" | "admin-store" | "admin-category";

export async function POST(request: Request) {
  const requestId = randomUUID();
  const startedAt = performance.now();
  const stageDurations: Record<string, number> = {};
  let db: Awaited<ReturnType<typeof createClient>> | null = null;
  let purposeForLog = "unknown";
  let fileBytes = 0;
  const timed = async <T,>(stage: string, operation: () => Promise<T> | PromiseLike<T>) => {
    const stageStartedAt = performance.now();
    try {
      return await operation();
    } finally {
      stageDurations[stage] = Number((performance.now() - stageStartedAt).toFixed(1));
    }
  };
  const finish = (body: Record<string, unknown>, status: number, outcome: string) => {
    logServerPerformance("matjark_media_upload_route", {
      requestId,
      purpose: purposeForLog,
      fileBytes,
      outcome,
      status,
      stageDurations,
      supabaseRequests: db ? getSupabaseFetchSnapshot(db) : null,
      totalMs: Number((performance.now() - startedAt).toFixed(1)),
    });
    return NextResponse.json(body, { status });
  };

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_UPLOAD_IMAGE_BYTES + 64 * 1024) return finish({ error: "file_size" }, 413, "request-too-large");

  db = await timed("clientCreation", () => createClient());
  const { data: { user } } = await timed("authentication", () => db!.auth.getUser());
  if (!user) return finish({ error: "unauthorized" }, 401, "unauthorized");
  const { data: profile } = await timed("profileAuthorization", () => db!.from("profiles").select("role,is_active").eq("id", user.id).maybeSingle());
  if (!profile?.is_active) return finish({ error: "forbidden" }, 403, "inactive-profile");

  let form: FormData;
  try {
    form = await timed("formParsing", () => request.formData());
  } catch (error) {
    console.error("Could not parse media upload form", { requestId, errorName: error instanceof Error ? error.name : "unknown" });
    return finish({ error: "invalid_form" }, 400, "invalid-form");
  }

  const file = form.get("file");
  const purpose = String(form.get("purpose") || "") as Purpose;
  purposeForLog = purpose;
  if (!(file instanceof File) || !["store-logo", "store-cover", "banner", "notification", "payment-qr", "merchant-product", "admin-product", "admin-store", "admin-category"].includes(purpose)) {
    return finish({ error: "invalid_request" }, 400, "invalid-request");
  }
  fileBytes = file.size;
  if (!file.size || file.size > MAX_UPLOAD_IMAGE_BYTES) return finish({ error: "file_size" }, 413, "file-size");

  let pathPrefix: string;
  let bucketName = "store-media";
  if (purpose === "store-logo" || purpose === "store-cover" || purpose === "merchant-product") {
    if (profile.role !== "vendor") return finish({ error: "forbidden" }, 403, "role-rejected");
    const { data: vendor } = await timed("merchantOwnership", () => db!.from("vendors").select("id").eq("owner_id", user.id).eq("status", "approved").maybeSingle());
    if (!vendor) return finish({ error: "forbidden" }, 403, "merchant-not-approved");
    pathPrefix = purpose === "merchant-product" ? vendor.id : `${vendor.id}/${purpose === "store-logo" ? "logo" : "cover"}`;
    if (purpose === "merchant-product") bucketName = "product-media";
  } else {
    if (!["admin", "super_admin"].includes(profile.role)) return finish({ error: "forbidden" }, 403, "role-rejected");
    if (purpose === "payment-qr" && profile.role !== "super_admin") return finish({ error: "forbidden" }, 403, "role-rejected");
    const permission = purpose === "payment-qr" ? "system.manage" : purpose === "banner" ? "marketing.manage" : purpose === "notification" ? "notifications.manage" : purpose === "admin-store" ? "stores.manage" : "catalog.manage";
    if (profile.role !== "super_admin") {
      const { data, error } = await timed("staffPermission", () => db!.rpc("has_staff_permission", { p_permission: permission }));
      if (error || data !== true) return finish({ error: "forbidden" }, 403, "permission-rejected");
    }
    if (purpose === "admin-store") {
      const storeId = String(form.get("store_id") || "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(storeId)) return finish({ error: "invalid_store" }, 400, "invalid-store");
      const { data: canUpload, error } = await timed("storeAuthorization", () => db!.rpc("can_upload_admin_store_media", { p_vendor_id: storeId }));
      if (error || canUpload !== true) return finish({ error: "forbidden" }, 403, "store-authorization-rejected");
      pathPrefix = `admin/stores/${storeId}`;
    } else {
      const directory = purpose === "payment-qr" ? "payments" : purpose === "banner" ? "banners" : purpose === "notification" ? "notifications" : purpose === "admin-category" ? "categories" : "products";
      pathPrefix = `admin/${directory}`;
    }
    if (purpose === "admin-product") bucketName = "product-media";
  }

  const bytes = await timed("readFileBytes", async () => Buffer.from(await file.arrayBuffer()));
  const detected = await timed("imageValidation", () => validateUploadedImage(bytes));
  if (!detected) return finish({ error: "unsupported_image" }, 415, "unsupported-image");

  let optimized: Awaited<ReturnType<typeof optimizeUploadedImage>>;
  try { optimized = await timed("imageOptimization", () => optimizeUploadedImage(bytes, {
    preserveOriginal: purpose === "payment-qr",
    maxDimension: purpose === "admin-category" ? 384 : 1600,
    quality: purpose === "admin-category" ? 78 : 82,
  })); }
  catch (error) {
    console.error("Media upload image optimization failed", {
      requestId,
      errorCode: error instanceof Error && error.message === "image_dimensions" ? "image_dimensions" : "invalid_image",
      errorName: error instanceof Error ? error.name : "unknown",
    });
    return finish({ error: error instanceof Error && error.message === "image_dimensions" ? "image_dimensions" : "invalid_image" }, 400, "image-optimization-failed");
  }

  const path = `${pathPrefix}/${randomUUID()}.${optimized.extension}`;
  const { error } = await timed("storageUpload", () => db!.storage.from(bucketName).upload(path, optimized.bytes, {
    contentType: optimized.mime,
    cacheControl: "31536000",
    upsert: false,
  }));
  if (error) return finish({ error: "upload_failed" }, 400, "storage-upload-failed");
  const { data } = db.storage.from(bucketName).getPublicUrl(path);
  return finish({ path, url: data.publicUrl, contentType: optimized.mime, bucket: bucketName, originalBytes: optimized.originalBytes, storedBytes: optimized.storedBytes, savedBytes: optimized.originalBytes - optimized.storedBytes }, 201, "uploaded");
}

import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { MAX_UPLOAD_IMAGE_BYTES, optimizeUploadedImage, validateUploadedImage } from "@/lib/media/validate-image";

export const runtime = "nodejs";

type Purpose = "store-logo" | "store-cover" | "banner" | "notification" | "payment-qr" | "merchant-product" | "admin-product" | "admin-store";

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_UPLOAD_IMAGE_BYTES + 64 * 1024) return NextResponse.json({ error: "file_size" }, { status: 413 });

  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data: profile } = await db.from("profiles").select("role,is_active").eq("id", user.id).maybeSingle();
  if (!profile?.is_active) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "invalid_form" }, { status: 400 });
  }

  const file = form.get("file");
  const purpose = String(form.get("purpose") || "") as Purpose;
  if (!(file instanceof File) || !["store-logo", "store-cover", "banner", "notification", "payment-qr", "merchant-product", "admin-product", "admin-store"].includes(purpose)) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  if (!file.size || file.size > MAX_UPLOAD_IMAGE_BYTES) return NextResponse.json({ error: "file_size" }, { status: 413 });

  let pathPrefix: string;
  let bucketName = "store-media";
  if (purpose === "store-logo" || purpose === "store-cover" || purpose === "merchant-product") {
    if (profile.role !== "vendor") return NextResponse.json({ error: "forbidden" }, { status: 403 });
    const { data: vendor } = await db.from("vendors").select("id").eq("owner_id", user.id).eq("status", "approved").maybeSingle();
    if (!vendor) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    pathPrefix = purpose === "merchant-product" ? vendor.id : `${vendor.id}/${purpose === "store-logo" ? "logo" : "cover"}`;
    if (purpose === "merchant-product") bucketName = "product-media";
  } else {
    if (!["admin", "super_admin"].includes(profile.role)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    if (purpose === "payment-qr" && profile.role !== "super_admin") return NextResponse.json({ error: "forbidden" }, { status: 403 });
    const permission = purpose === "payment-qr" ? "system.manage" : purpose === "banner" ? "marketing.manage" : purpose === "notification" ? "notifications.manage" : purpose === "admin-store" ? "stores.manage" : "catalog.manage";
    if (profile.role !== "super_admin") {
      const { data, error } = await db.rpc("has_staff_permission", { p_permission: permission });
      if (error || data !== true) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }
    if (purpose === "admin-store") {
      const storeId = String(form.get("store_id") || "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(storeId)) return NextResponse.json({ error: "invalid_store" }, { status: 400 });
      const { data: canUpload, error } = await db.rpc("can_upload_admin_store_media", { p_vendor_id: storeId });
      if (error || canUpload !== true) return NextResponse.json({ error: "forbidden" }, { status: 403 });
      pathPrefix = `admin/stores/${storeId}`;
    } else {
      const directory = purpose === "payment-qr" ? "payments" : purpose === "banner" ? "banners" : purpose === "notification" ? "notifications" : "products";
      pathPrefix = `admin/${directory}`;
    }
    if (purpose === "admin-product") bucketName = "product-media";
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const detected = await validateUploadedImage(bytes);
  if (!detected) return NextResponse.json({ error: "unsupported_image" }, { status: 415 });

  let optimized: Awaited<ReturnType<typeof optimizeUploadedImage>>;
  try { optimized = await optimizeUploadedImage(bytes, { preserveOriginal: purpose === "payment-qr" }); }
  catch (error) { return NextResponse.json({ error: error instanceof Error && error.message === "image_dimensions" ? "image_dimensions" : "invalid_image" }, { status: 400 }); }

  const path = `${pathPrefix}/${randomUUID()}.${optimized.extension}`;
  const { error } = await db.storage.from(bucketName).upload(path, optimized.bytes, {
    contentType: optimized.mime,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) return NextResponse.json({ error: "upload_failed" }, { status: 400 });
  const { data } = db.storage.from(bucketName).getPublicUrl(path);
  return NextResponse.json({ path, url: data.publicUrl, contentType: optimized.mime, bucket: bucketName, originalBytes: optimized.originalBytes, storedBytes: optimized.storedBytes, savedBytes: optimized.originalBytes - optimized.storedBytes }, { status: 201 });
}

import { createClient } from "@/lib/supabase/server";
import { imageTooLargeResponse, watermarkImageResponse } from "@/lib/product-watermark";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

export async function GET(request: Request, { params }: { params: Promise<{ id: string; imageId: string }> }) {
  const { id, imageId } = await params;
  if (!uuidPattern.test(id) || !uuidPattern.test(imageId)) return new Response(null, { status: 404 });
  const db = await createClient();
  const { data: image, error } = await db.from("used_listing_images").select("id,storage_path").eq("id", imageId).eq("listing_id", id).maybeSingle();
  if (error || !image) return new Response(null, { status: 404 });

  const { data: file, error: downloadError } = await db.storage.from("used-listings").download(image.storage_path);
  if (downloadError || !file) return new Response(null, { status: 404 });
  if (file.size > MAX_IMAGE_BYTES) return imageTooLargeResponse();
  const bytes = Buffer.from(await file.arrayBuffer());
  return watermarkImageResponse(bytes, `matjark-used-${id}-photo`, new URL(request.url).searchParams.get("download") === "1", `used-${id}-${imageId}`);
}

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { imageTooLargeResponse, watermarkImageResponse } from "@/lib/product-watermark";

export const runtime = "nodejs";
export const revalidate = 3600;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

async function readLimited(response: Response) {
  const declaredSize = Number(response.headers.get("content-length") || 0);
  if (declaredSize > MAX_IMAGE_BYTES) return null;
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_IMAGE_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)));
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidPattern.test(id)) return new Response(null, { status: 404 });
  const url = new URL(request.url);
  const index = Number(url.searchParams.get("index"));
  if (!Number.isInteger(index) || index < 0 || index > 4) return new Response(null, { status: 400 });

  const configuredUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!configuredUrl || !publishableKey) return new Response(null, { status: 503 });
  const db = createSupabaseClient(configuredUrl, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: product, error } = await db.from("products").select("images").eq("id", id).maybeSingle();
  if (error || !product || !Array.isArray(product.images)) return new Response(null, { status: 404 });
  const imageUrl = product.images[index];
  if (typeof imageUrl !== "string") return new Response(null, { status: 404 });

  let source: URL;
  try {
    source = new URL(imageUrl);
    if (source.origin !== new URL(configuredUrl).origin || !source.pathname.startsWith("/storage/v1/object/public/product-media/")) return new Response(null, { status: 404 });
  } catch {
    return new Response(null, { status: 404 });
  }

  let response: Response;
  try {
    response = await fetch(source.origin + source.pathname, {
      cache: "force-cache",
      redirect: "error",
    });
  } catch {
    return new Response(null, { status: 502 });
  }
  if (!response.ok) return new Response(null, { status: response.status === 404 ? 404 : 502 });
  const bytes = await readLimited(response);
  if (!bytes) return imageTooLargeResponse();
  return watermarkImageResponse(bytes, `matjark-product-${id}-photo-${index + 1}`, url.searchParams.get("download") === "1", `product-${id}-${index}`);
}

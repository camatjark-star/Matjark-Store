import "server-only";

import { fileTypeFromBuffer } from "file-type";
import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { optimizeUploadedImage } from "@/lib/media/validate-image";

const bucketName = "used-listings";
const allowedConditions = new Set(["like_new", "very_good", "good", "needs_repair", "new"]);
const maxPhotoBytes = 5 * 1024 * 1024;

type PhotoOrder = { kind: "existing"; path: string } | { kind: "new"; index: number };
type ListingPayload = { title: string; description: string; categoryId: string; price: number; contactPhone: string; condition: string; brand: string | null; model: string | null; location: string | null; order: PhotoOrder[]; primary: string };

export function rejectForeignOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return null;
  try {
    return new URL(origin).origin === request.nextUrl.origin ? null : NextResponse.json({ error: "origin" }, { status: 403 });
  } catch {
    return NextResponse.json({ error: "origin" }, { status: 403 });
  }
}

function readField(form: FormData, key: string, maxLength: number) {
  const value = String(form.get(key) ?? "").trim();
  return value ? value.slice(0, maxLength) : "";
}

function containsContactDetails(value: string) {
  return /[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/.test(value) || /(?:\+?\d[\s().-]*){9,}/.test(value);
}

function normalizeContactPhone(value: string) {
  const westernDigits = value.replace(/[٠-٩۰-۹]/g, (digit) => String.fromCharCode(digit.charCodeAt(0) - (digit >= "۰" && digit <= "۹" ? 0x06f0 : 0x0660) + 48));
  let normalized = westernDigits.replace(/[\s().-]/g, "");
  if (normalized.startsWith("00")) normalized = `+${normalized.slice(2)}`;
  if (/^01[0125][0-9]{8}$/.test(normalized)) normalized = `+20${normalized.slice(1)}`;
  else if (/^1[0125][0-9]{8}$/.test(normalized)) normalized = `+20${normalized}`;
  else if (/^20?1[0125][0-9]{8}$/.test(normalized)) normalized = `+${normalized.startsWith("20") ? normalized : `20${normalized}`}`;
  if (!/^\+[1-9][0-9]{7,14}$/.test(normalized)) return null;
  return normalized;
}

function parsePayload(form: FormData, files: File[]): ListingPayload | string {
  const title = readField(form, "title", 160);
  const description = readField(form, "description", 5000);
  const categoryId = readField(form, "category_id", 64);
  const priceText = readField(form, "price", 32);
  const price = Number(priceText);
  const contactPhone = normalizeContactPhone(readField(form, "contact_phone", 40));
  const condition = readField(form, "condition", 32);
  let order: PhotoOrder[];
  try {
    const parsed: unknown = JSON.parse(readField(form, "photo_order", 10000));
    if (!Array.isArray(parsed)) return "invalid";
    order = parsed as PhotoOrder[];
  } catch { return "invalid"; }
  const primary = readField(form, "primary_photo", 300);
  if (title.length < 3 || description.length < 10 || form.get("contact_phone_consent") !== "on" || !/^[0-9a-f-]{36}$/i.test(categoryId)
    || !Number.isFinite(price) || price <= 0 || price > 100000000 || Math.round(price * 100) !== price * 100
    || !contactPhone || !allowedConditions.has(condition) || order.length < 1 || order.length > 8 || files.length > 8) return "invalid";
  if ([title, description, readField(form, "brand", 100), readField(form, "model", 100), readField(form, "location", 120)].some(containsContactDetails)) return "contact";
  const newIndexes = order.filter((entry) => entry?.kind === "new").map((entry) => (entry as { index: number }).index);
  if (newIndexes.some((index) => !Number.isInteger(index) || index < 0 || index >= files.length)
    || new Set(newIndexes).size !== newIndexes.length || newIndexes.length !== files.length) return "invalid";
  const existingPaths = order.filter((entry) => entry?.kind === "existing").map((entry) => (entry as { path: string }).path);
  if (existingPaths.some((path) => typeof path !== "string" || path.length > 300) || new Set(existingPaths).size !== existingPaths.length) return "invalid";
  if (!order.some((entry) => (entry.kind === "new" ? `new:${entry.index}` : `old:${entry.path}`) === primary)) return "invalid";
  return {
    title, description, categoryId, price, contactPhone, condition,
    brand: readField(form, "brand", 100) || null,
    model: readField(form, "model", 100) || null,
    location: readField(form, "location", 120) || null,
    order, primary,
  };
}

async function validateFiles(files: File[]) {
  const checked: Array<{ file: File; bytes: Uint8Array; extension: string; mime: string }> = [];
  for (const file of files) {
    if (!(file instanceof File) || file.size <= 0 || file.size > maxPhotoBytes) return null;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const detected = await fileTypeFromBuffer(bytes);
    if (!detected || !["image/jpeg", "image/png", "image/webp", "image/avif"].includes(detected.mime)) return null;
    checked.push({ file, bytes, extension: detected.ext === "jpeg" ? "jpg" : detected.ext, mime: detected.mime });
  }
  return checked;
}

async function uploadPhotos(db: SupabaseClient, userId: string, listingId: string, files: File[]) {
  const checked = await validateFiles(files);
  if (!checked) return null;
  const uploaded: string[] = [];
  for (const item of checked) {
    let optimized: Awaited<ReturnType<typeof optimizeUploadedImage>>;
    try { optimized = await optimizeUploadedImage(Buffer.from(item.bytes)); }
    catch { if (uploaded.length) await db.storage.from(bucketName).remove(uploaded); return null; }
    const path = `${userId}/${listingId}/${crypto.randomUUID()}.${optimized.extension}`;
    const { error } = await db.storage.from(bucketName).upload(path, optimized.bytes, { contentType: optimized.mime, cacheControl: "3600", upsert: false });
    if (error) {
      if (uploaded.length) await db.storage.from(bucketName).remove(uploaded);
      return null;
    }
    uploaded.push(path);
  }
  return uploaded;
}

async function hasActiveCategory(db: SupabaseClient, categoryId: string) {
  const { data, error } = await db.from("used_listing_categories").select("id").eq("id", categoryId).eq("is_active", true).maybeSingle();
  return Boolean(data && !error);
}

export async function createListingFromForm(db: SupabaseClient, userId: string, form: FormData) {
  const files = form.getAll("photos").filter((entry): entry is File => entry instanceof File && entry.size > 0);
  const payload = parsePayload(form, files);
  if (typeof payload === "string") return NextResponse.json({ error: payload }, { status: 400 });
  if (payload.order.some((entry) => entry.kind === "existing")) return NextResponse.json({ error: "invalid" }, { status: 400 });
  if (!(await hasActiveCategory(db, payload.categoryId))) return NextResponse.json({ error: "category" }, { status: 400 });
  const { data: listing, error: listingError } = await db.from("used_listings").insert({
    owner_id: userId, category_id: payload.categoryId, title: payload.title, description: payload.description,
    price: payload.price, contact_phone: payload.contactPhone, contact_phone_consent_at: new Date().toISOString(), condition: payload.condition, brand: payload.brand, model: payload.model, location: payload.location,
  }).select("id").single();
  if (listingError || !listing) return NextResponse.json({ error: listingError?.code === "23505" ? "duplicate" : "save" }, { status: 400 });
  const uploaded = await uploadPhotos(db, userId, listing.id, files);
  if (!uploaded) {
    await db.from("used_listings").delete().eq("id", listing.id).eq("owner_id", userId);
    return NextResponse.json({ error: "photos" }, { status: 400 });
  }
  const imageRows = payload.order.map((entry, index) => ({ listing_id: listing.id, storage_path: uploaded[(entry as { index: number }).index], sort_order: index, is_primary: `new:${(entry as { index: number }).index}` === payload.primary }));
  const { error: imageError } = await db.from("used_listing_images").insert(imageRows);
  if (imageError) {
    await db.storage.from(bucketName).remove(uploaded);
    await db.from("used_listings").delete().eq("id", listing.id).eq("owner_id", userId);
    return NextResponse.json({ error: "photos" }, { status: 400 });
  }
  return NextResponse.json({ id: listing.id }, { status: 201 });
}

export async function updateListingFromForm(db: SupabaseClient, userId: string, listingId: string, form: FormData) {
  if (!/^[0-9a-f-]{36}$/i.test(listingId)) return NextResponse.json({ error: "missing" }, { status: 404 });
  const { data: current, error: currentError } = await db.from("used_listings").select("id,status").eq("id", listingId).eq("owner_id", userId).maybeSingle();
  if (currentError || !current) return NextResponse.json({ error: "missing" }, { status: 404 });
  if (current.status === "sold") return NextResponse.json({ error: "closed" }, { status: 409 });
  const [{ data: oldImages }, files] = await Promise.all([
    db.from("used_listing_images").select("id,storage_path").eq("listing_id", listingId).order("sort_order"),
    Promise.resolve(form.getAll("photos").filter((entry): entry is File => entry instanceof File && entry.size > 0)),
  ]);
  const payload = parsePayload(form, files);
  if (typeof payload === "string") return NextResponse.json({ error: payload }, { status: 400 });
  const allowedPaths = new Set((oldImages ?? []).map((image) => image.storage_path));
  if (payload.order.some((entry) => entry.kind === "existing" && !allowedPaths.has(entry.path))) return NextResponse.json({ error: "image-owner" }, { status: 403 });
  if (!(await hasActiveCategory(db, payload.categoryId))) return NextResponse.json({ error: "category" }, { status: 400 });
  const uploaded = await uploadPhotos(db, userId, listingId, files);
  if (!uploaded) return NextResponse.json({ error: "photos" }, { status: 400 });
  const pathOrder = payload.order.map((entry) => entry.kind === "new" ? uploaded[entry.index] : entry.path);
  const primaryPath = payload.primary.startsWith("new:") ? uploaded[Number(payload.primary.slice(4))] : payload.primary.slice(4);
  const { error: listingError } = await db.from("used_listings").update({
    category_id: payload.categoryId, title: payload.title, description: payload.description, price: payload.price,
    contact_phone: payload.contactPhone, contact_phone_consent_at: new Date().toISOString(), condition: payload.condition, brand: payload.brand, model: payload.model, location: payload.location,
  }).eq("id", listingId).eq("owner_id", userId);
  if (listingError) {
    if (uploaded.length) await db.storage.from(bucketName).remove(uploaded);
    return NextResponse.json({ error: "save" }, { status: 400 });
  }
  await db.from("used_listing_images").update({ is_primary: false }).eq("listing_id", listingId);
  const oldByPath = new Map((oldImages ?? []).map((image) => [image.storage_path, image]));
  const retained = new Set(pathOrder);
  const deletedPaths = (oldImages ?? []).filter((image) => !retained.has(image.storage_path)).map((image) => image.storage_path);
  if (deletedPaths.length) await db.from("used_listing_images").delete().eq("listing_id", listingId).in("storage_path", deletedPaths);
  for (const [index, path] of pathOrder.entries()) {
    const old = oldByPath.get(path);
    const result = old
      ? await db.from("used_listing_images").update({ sort_order: index, is_primary: path === primaryPath }).eq("id", old.id).eq("listing_id", listingId)
      : await db.from("used_listing_images").insert({ listing_id: listingId, storage_path: path, sort_order: index, is_primary: path === primaryPath });
    if (result.error) return NextResponse.json({ error: "photos" }, { status: 400 });
  }
  if (deletedPaths.length) await db.storage.from(bucketName).remove(deletedPaths);
  return NextResponse.json({ id: listingId }, { status: 200 });
}

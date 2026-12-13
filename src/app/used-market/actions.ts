"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdminPermission, requireUser } from "@/lib/auth";

const uuidPattern = /^[0-9a-f-]{36}$/i;

export async function updateOwnerListingStatus(form: FormData) {
  const { db } = await requireUser("/used-market/my-listings");
  const id = String(form.get("listing_id") || "").trim();
  const status = String(form.get("status") || "");
  if (!uuidPattern.test(id) || !["paused", "sold", "pending"].includes(status)) redirect("/used-market/my-listings?error=action");
  const { error } = await db.rpc("set_used_listing_owner_status", { p_listing_id: id, p_status: status });
  if (error) redirect("/used-market/my-listings?error=action");
  revalidatePath("/used-market"); revalidatePath("/used-market/my-listings"); revalidatePath(`/used-market/${id}`);
  redirect("/used-market/my-listings?updated=1");
}

export async function deleteOwnerListing(form: FormData) {
  const { db, user } = await requireUser("/used-market/my-listings");
  const id = String(form.get("listing_id") || "").trim();
  if (!uuidPattern.test(id)) redirect("/used-market/my-listings?error=delete");
  const { data: images } = await db.from("used_listing_images").select("storage_path").eq("listing_id", id);
  const { data, error } = await db.from("used_listings").delete().eq("id", id).eq("owner_id", user.id).select("id").maybeSingle();
  if (error || !data) redirect("/used-market/my-listings?error=delete");
  const paths = (images ?? []).map((image) => image.storage_path);
  if (paths.length) await db.storage.from("used-listings").remove(paths);
  revalidatePath("/used-market"); revalidatePath("/used-market/my-listings");
  redirect("/used-market/my-listings?deleted=1");
}

export async function moderateUsedListing(form: FormData) {
  const { db } = await requireAdminPermission("used_listings.manage", "/admin/used-market");
  const id = String(form.get("listing_id") || "").trim();
  const action = String(form.get("review_action") || "");
  const reason = String(form.get("reason") || "").trim().slice(0, 1000);
  const featured = form.get("featured") === "on";
  if (!uuidPattern.test(id) || !["published", "rejected", "suspended", "paused", "sold"].includes(action)) redirect("/admin/used-market?error=invalid");
  const { error } = await db.rpc("review_used_listing", { p_listing_id: id, p_status: action, p_reason: reason || null, p_featured: featured });
  if (error) redirect("/admin/used-market?error=review");
  revalidatePath("/admin/used-market"); revalidatePath("/used-market"); revalidatePath("/used-market/my-listings"); revalidatePath(`/used-market/${id}`);
  redirect("/admin/used-market?updated=1");
}

export async function setUsedMarketDuration(form: FormData) {
  const { db } = await requireAdminPermission("used_listings.manage", "/admin/used-market");
  const days = Math.trunc(Number(form.get("listing_duration_days")));
  const { error } = await db.rpc("update_used_market_duration", { p_days: days });
  if (error) redirect("/admin/used-market?error=settings");
  revalidatePath("/admin/used-market");
  redirect("/admin/used-market?saved=1");
}

export async function createUsedMarketCategory(form: FormData) {
  const { db } = await requireAdminPermission("used_listings.manage", "/admin/used-market");
  const name = String(form.get("name") || "").trim().slice(0, 80);
  if (name.length < 2) redirect("/admin/used-market?error=category");
  const slug = `custom-${crypto.randomUUID().slice(0, 12)}`;
  const { error } = await db.from("used_listing_categories").insert({ slug, name: { ar: name, en: name }, sort_order: 100 });
  if (error) redirect("/admin/used-market?error=category");
  revalidatePath("/admin/used-market"); revalidatePath("/used-market");
  redirect("/admin/used-market?saved=1");
}

export async function updateUsedMarketCategory(form: FormData) {
  const { db } = await requireAdminPermission("used_listings.manage", "/admin/used-market");
  const id = String(form.get("category_id") || "").trim();
  const active = String(form.get("is_active") || "") === "true";
  if (!uuidPattern.test(id)) redirect("/admin/used-market?error=category");
  const { error } = await db.from("used_listing_categories").update({ is_active: active, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) redirect("/admin/used-market?error=category");
  revalidatePath("/admin/used-market"); revalidatePath("/used-market");
  redirect("/admin/used-market?saved=1");
}

export async function reviewUsedMarketReport(form: FormData) {
  const { db } = await requireAdminPermission("used_listings.manage", "/admin/used-market");
  const id = String(form.get("report_id") || "").trim();
  const status = String(form.get("status") || "");
  if (!uuidPattern.test(id) || !["reviewing", "resolved", "dismissed"].includes(status)) redirect("/admin/used-market?tab=reports&error=report");
  const { error } = await db.rpc("review_used_listing_report", { p_report_id: id, p_status: status });
  if (error) redirect("/admin/used-market?tab=reports&error=report");
  revalidatePath("/admin/used-market");
  redirect("/admin/used-market?tab=reports&saved=1");
}

export async function deleteModeratedUsedListing(form: FormData) {
  const { db } = await requireAdminPermission("used_listings.manage", "/admin/used-market");
  const id = String(form.get("listing_id") || "").trim();
  if (!uuidPattern.test(id)) redirect("/admin/used-market?error=delete");
  const { data: images } = await db.from("used_listing_images").select("storage_path").eq("listing_id", id);
  const paths = (images ?? []).map((image) => image.storage_path);
  if (paths.length) await db.storage.from("used-listings").remove(paths);
  const { error } = await db.from("used_listings").delete().eq("id", id);
  if (error) redirect("/admin/used-market?error=delete");
  revalidatePath("/admin/used-market"); revalidatePath("/used-market");
  redirect("/admin/used-market?deleted=1");
}

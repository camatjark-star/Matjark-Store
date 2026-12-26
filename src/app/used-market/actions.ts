"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";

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













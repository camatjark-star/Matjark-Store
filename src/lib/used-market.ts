import { t } from "@/i18n";

export type UsedListingImage = { id?: string; storage_path: string; is_primary: boolean; sort_order: number; signedUrl?: string };
export type UsedListing = {
  id: string; owner_id?: string; category_id: string; title: string; description: string; price: number | string;
  contact_phone?: string | null; contact_phone_consent_at?: string | null;
  condition: string; brand?: string | null; model?: string | null; location?: string | null; contact_method?: string;
  status: string; rejection_reason?: string | null; featured?: boolean; view_count?: number; published_at?: string | null;
  expires_at?: string | null; created_at: string; updated_at?: string;
  category?: { id: string; name: Record<string, string>; slug: string } | { id: string; name: Record<string, string>; slug: string }[] | null;
  images?: UsedListingImage[];
};

export function listingCategory(listing: Pick<UsedListing, "category">) {
  return Array.isArray(listing.category) ? listing.category[0] ?? null : listing.category ?? null;
}

export const CONDITION_KEYS: Record<string, string> = {
  like_new: "conditionLikeNew", very_good: "conditionVeryGood", good: "conditionGood",
  needs_repair: "conditionNeedsRepair", new: "conditionNew",
};

export const REPORT_KEYS: Record<string, string> = {
  misleading: "reportMisleading", prohibited: "reportProhibited", scam: "reportScam", duplicate: "reportDuplicate", other: "reportOther",
};

export function conditionLabel(condition: string) {
  const key = CONDITION_KEYS[condition];
  return key ? t(`usedMarket.${key}`) : t("usedMarket.condition");
}

export function listingStatus(listing: { status: string; expires_at?: string | null }) {
  if (listing.status === "published" && listing.expires_at && new Date(listing.expires_at).getTime() <= Date.now()) return "expired";
  return listing.status;
}

export function listingStatusLabel(status: string) {
  const labels: Record<string, string> = {
    pending: "statusPending", published: "statusPublished", rejected: "statusRejected", paused: "statusPaused",
    sold: "statusSold", expired: "statusExpired", suspended: "statusSuspended",
  };
  return t(`usedMarket.${labels[status] ?? "statusPending"}`);
}

export async function signUsedListingImages(db: Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>>, images: UsedListingImage[] = []) {
  if (!images.length) return [] as UsedListingImage[];
  const { data } = await db.storage.from("used-listings").createSignedUrls(images.map((image) => image.storage_path), 900);
  const signedByPath = new Map((data ?? []).filter((item) => item.signedUrl).map((item) => [item.path, item.signedUrl!]));
  return images.map((image) => ({ ...image, signedUrl: signedByPath.get(image.storage_path) }));
}


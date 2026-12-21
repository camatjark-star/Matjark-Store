import { cache } from "react";
import type { createClient } from "@/lib/supabase/server";

type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>;

const readMerchantAssignmentSetting = cache(async (db: ServerSupabaseClient) => {
  const { data, error } = await db.from("app_settings").select("value").eq("key", "delivery.merchant_driver_management_enabled").maybeSingle();
  return { enabled: data?.value === true, errorCode: error?.code ?? null };
});

export function getMerchantDriverAssignmentSetting(db: ServerSupabaseClient) {
  return readMerchantAssignmentSetting(db);
}

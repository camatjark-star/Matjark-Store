import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { appOrigins, appRoutes } from "@/lib/app-origins";
import { isMissingInventoryModeColumn } from "@/lib/inventory";
import { getSupabaseFetchSnapshot, logLocalSupabasePerformance, logServerPerformance } from "@/lib/performance-diagnostics";
import { getSafeErrorDetails } from "@/lib/safe-error-details";
export type StaffPermission = "catalog.manage" | "orders.manage" | "customers.manage";
type AuthProfile = { role: string; full_name: string | null; is_active: boolean; staff_permissions_enforced: boolean | null };

// React.cache is scoped to a server render request. It shares the verified identity
// and profile between layouts and pages without retaining user data across requests.
const getRequestAuthContext = cache(async () => {
  const requestId = crypto.randomUUID();
  const startedAt = performance.now();
  const db = await createClient();
  const sessionStartedAt = performance.now();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError) {
    console.error("Could not verify the authenticated storefront user.", getSafeErrorDetails(authError));
    throw authError;
  }
  const sessionRetrievalMs = performance.now() - sessionStartedAt;
  let profile: AuthProfile | null = null;
  let profileReadMs = 0;

  if (user) {
    const profileStartedAt = performance.now();
    const { data, error } = await db.from("profiles")
      .select("role,full_name,is_active,staff_permissions_enforced")
      .eq("id", user.id)
      .maybeSingle();
    if (error) {
      console.error("Could not load the authenticated user's authorization profile.", getSafeErrorDetails(error));
      throw error;
    }
    profileReadMs = performance.now() - profileStartedAt;
    profile = data as AuthProfile | null;
  }

  logLocalSupabasePerformance("matjark_auth_context", db, {
    requestId,
    stageName: "authentication-and-profile",
    sessionReads: 1,
    profileReads: user ? 1 : 0,
    sessionRetrievalMs: Number(sessionRetrievalMs.toFixed(1)),
    profileReadMs: Number(profileReadMs.toFixed(1)),
    remainingMs: Number((performance.now() - startedAt - sessionRetrievalMs - profileReadMs).toFixed(1)),
  });
  return { db, user, profile };
});

export async function getOptionalUser() {
  return getRequestAuthContext();
}

export async function requireUser(next = "/account") {
  const { db, user, profile } = await getRequestAuthContext();
  if (!user) redirect(`${appRoutes.login}?next=${encodeURIComponent(next)}`);
  if (!profile?.is_active) redirect(`${appRoutes.login}?denied=inactive&next=${encodeURIComponent(next)}`);
  return { db, user };
}

export async function requireAdmin(next = "/admin") {
  const { db, user, profile } = await getRequestAuthContext();
  if (!user) redirect(`${appRoutes.login}?next=${encodeURIComponent(next)}`);
  if (!profile?.is_active) redirect(`${appRoutes.login}?denied=inactive&next=${encodeURIComponent(next)}`);
  if (!["admin", "super_admin"].includes(profile.role)) redirect("/account?denied=admin");
  return { db, user, profile };
}

const checkStaffPermission = cache(async (db: Awaited<ReturnType<typeof createClient>>, permission: string) => {
  const startedAt = performance.now();
  const { data, error } = await db.rpc("has_staff_permission", { p_permission: permission });
  const allowed = !error && data === true;
  logServerPerformance("matjark_authorization", {
    requestId: crypto.randomUUID(),
    check: "has_staff_permission",
    permission,
    requestCount: 1,
    durationMs: Number((performance.now() - startedAt).toFixed(1)),
    allowed,
    errorCode: error?.code ?? null,
  });
  return allowed;
});

export async function requireAdminPermission(permission: string, next = "/admin") {
  const result = await requireAdmin(next);
  if (result.profile.role !== "super_admin" && !await checkStaffPermission(result.db, permission)) {
    redirect("/account?denied=permission");
  }
  return result;
}

const readMyStaffPermissions = cache(async (db: Awaited<ReturnType<typeof createClient>>) => {
  const startedAt = performance.now();
  const { data, error } = await db.rpc("get_my_staff_permissions");
  const permissions = error || !Array.isArray(data) ? [] as string[] : data as string[];
  logServerPerformance("matjark_authorization", {
    requestId: crypto.randomUUID(),
    check: "get_my_staff_permissions",
    requestCount: 1,
    durationMs: Number((performance.now() - startedAt).toFixed(1)),
    permissionCount: permissions.length,
    errorCode: error?.code ?? null,
  });
  return permissions;
});

export async function getMyStaffPermissions(db: Awaited<ReturnType<typeof createClient>>) {
  return readMyStaffPermissions(db);
}
export async function requireSuperAdmin(next = "/admin/employees") { const result = await requireAdmin(next); if (result.profile.role !== "super_admin") redirect("/admin?denied=owner"); return result; }
const getRequestMerchantVendor = cache(async (db: Awaited<ReturnType<typeof createClient>>, ownerId: string) => {
  const requestId = crypto.randomUUID();
  const startedAt = performance.now();
  const snapshotBefore = getSupabaseFetchSnapshot(db);
  const vendorFields = "id,business_name,owner_name,phone,email,store_address,latitude,longitude,category_id,logo_url,banner_url,status,is_open,slug,description,city,region,specialization";
  let inventoryModeAvailable = true;
  let vendorQuery = await db.from("vendors")
    .select(`${vendorFields},inventory_mode`)
    .eq("owner_id", ownerId)
    .eq("status", "approved")
    .maybeSingle();

  if (isMissingInventoryModeColumn(vendorQuery.error)) {
    inventoryModeAvailable = false;
    vendorQuery = await db.from("vendors")
      .select(vendorFields)
      .eq("owner_id", ownerId)
      .eq("status", "approved")
      .maybeSingle();
  }
  logServerPerformance("matjark_merchant_context", () => {
    const snapshot = getSupabaseFetchSnapshot(db);
    const requests = snapshot.requests.slice(snapshotBefore.fetchCount);
    return {
      requestId,
      stageName: "merchant-vendor-retrieval",
      durationMs: Number((performance.now() - startedAt).toFixed(1)),
      outcome: vendorQuery.error ? "failed" : vendorQuery.data ? "loaded" : "not-found",
      inventoryModeFallback: !inventoryModeAvailable,
      errorCode: vendorQuery.error?.code ?? null,
      supabaseRequestCount: requests.length,
      supabaseRequestMs: Number((snapshot.fetchDurationMs - snapshotBefore.fetchDurationMs).toFixed(1)),
      authRequestCount: requests.filter((request) => request.service === "auth").length,
      databaseRequestCount: requests.filter((request) => request.service === "database").length,
      rpcRequestCount: requests.filter((request) => request.service === "rpc").length,
      storageRequestCount: requests.filter((request) => request.service === "storage").length,
      supabaseRequests: requests,
    };
  });
  if (vendorQuery.error) throw vendorQuery.error;
  return {
    vendor: vendorQuery.data,
    inventoryModeAvailable,
  };
});

export async function requireMerchant(next = "/merchant") {
  const { db, user, profile } = await getRequestAuthContext();
  if (!user) redirect(`${appRoutes.login}?next=${encodeURIComponent(next)}`);
  if (!profile?.is_active || profile.role !== "vendor") redirect(`${appOrigins.control}${appRoutes.controlMerchantApplication}?denied=merchant`);

  // Layout and page share this only within the current Server Component request.
  const { vendor, inventoryModeAvailable } = await getRequestMerchantVendor(db, user.id);
  if (!vendor) redirect(`${appOrigins.control}${appRoutes.controlMerchantApplication}?denied=merchant`);

  return {
    db,
    user,
    vendor: {
      ...vendor,
      inventory_mode: inventoryModeAvailable ? vendor.inventory_mode ?? "tracked" : "tracked",
      inventory_mode_available: inventoryModeAvailable,
    },
  };
}

export async function requireDriver(next = "/driver") {
  const { db, user, profile } = await getRequestAuthContext();
  if (!user) redirect(`${appRoutes.login}?next=${encodeURIComponent(next)}`);
  if (!profile?.is_active || profile.role !== "driver") redirect("/account?denied=driver");
  return { db, user, profile };
}


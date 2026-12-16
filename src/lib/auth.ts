import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isMissingInventoryModeColumn } from "@/lib/inventory";
export type StaffPermission = "catalog.manage" | "orders.manage" | "customers.manage";
export async function requireUser(next = "/account") { const db = await createClient(); const { data: { user } } = await db.auth.getUser(); if (!user) redirect(`/login?next=${encodeURIComponent(next)}`); const { data: profile } = await db.from("profiles").select("is_active").eq("id", user.id).maybeSingle(); if (!profile?.is_active) redirect(`/login?denied=inactive&next=${encodeURIComponent(next)}`); return { db, user }; }
export async function requireAdmin(next = "/admin") { const { db, user } = await requireUser(next); const { data } = await db.from("profiles").select("role,full_name,is_active,staff_permissions_enforced").eq("id", user.id).maybeSingle(); if (!data?.is_active || !["admin", "super_admin"].includes(data.role)) redirect("/account?denied=admin"); return { db, user, profile: data }; }
export async function requireAdminPermission(permission: string, next = "/admin") { const result = await requireAdmin(next); if (result.profile.role !== "super_admin") { const { data, error } = await result.db.rpc("has_staff_permission", { p_permission: permission }); if (error || data !== true) redirect("/account?denied=permission"); } return result; }
export async function getMyStaffPermissions(db: Awaited<ReturnType<typeof createClient>>) { const { data, error } = await db.rpc("get_my_staff_permissions"); return error || !Array.isArray(data) ? [] as string[] : data as string[]; }
export async function requireSuperAdmin(next = "/admin/employees") { const result = await requireAdmin(next); if (result.profile.role !== "super_admin") redirect("/admin?denied=owner"); return result; }
export async function requireMerchant(next = "/merchant") {
  const { db, user } = await requireUser(next);
  const { data: profile } = await db.from("profiles").select("role,is_active").eq("id", user.id).maybeSingle();
  if (!profile?.is_active || profile.role !== "vendor") redirect("/become-merchant?denied=merchant");

  const vendorFields = "id,business_name,owner_name,phone,email,store_address,latitude,longitude,category_id,logo_url,banner_url,status,is_open,slug,description,city,region,specialization";
  let inventoryModeAvailable = true;
  let vendorQuery = await db.from("vendors")
    .select(`${vendorFields},inventory_mode`)
    .eq("owner_id", user.id)
    .eq("status", "approved")
    .maybeSingle();

  if (isMissingInventoryModeColumn(vendorQuery.error)) {
    inventoryModeAvailable = false;
    vendorQuery = await db.from("vendors")
      .select(vendorFields)
      .eq("owner_id", user.id)
      .eq("status", "approved")
      .maybeSingle();
  }
  if (vendorQuery.error) throw vendorQuery.error;
  if (!vendorQuery.data) redirect("/become-merchant?denied=merchant");

  return {
    db,
    user,
    vendor: {
      ...vendorQuery.data,
      inventory_mode: inventoryModeAvailable ? vendorQuery.data.inventory_mode ?? "tracked" : "tracked",
      inventory_mode_available: inventoryModeAvailable,
    },
  };
}


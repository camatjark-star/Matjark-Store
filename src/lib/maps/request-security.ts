import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { canAccessMapsOrder } from "@/lib/maps/authorization";

export type MapsProfile = { role: string; is_active: boolean };
export type AuthorizedMapsOrder = {
  id: string;
  customer_id: string;
  vendor_id: string | null;
  local_store_id: string | null;
  delivery_driver_type: string;
  driver_id: string | null;
  address_id: string | null;
  status: string;
  admin_deleted_at: string | null;
};

export type MapsRequestContext = {
  db: Awaited<ReturnType<typeof createClient>>;
  user: { id: string };
  profile: MapsProfile;
};

export type MapsOrderContext = MapsRequestContext & {
  serviceDb: ReturnType<typeof createAdminClient>;
  order: AuthorizedMapsOrder;
};

export async function authenticateMapsRequest(): Promise<
  | { ok: true; context: MapsRequestContext }
  | { ok: false; response: Response }
> {
  let db: Awaited<ReturnType<typeof createClient>>;
  try {
    db = await createClient();
  } catch {
    return { ok: false, response: Response.json({ error: "تعذر الاتصال بخدمة الحسابات." }, { status: 503 }) };
  }
  const { data: { user }, error } = await db.auth.getUser();
  if (error || !user) return { ok: false, response: Response.json({ error: "سجّل الدخول لاستخدام الخرائط." }, { status: 401 }) };
  const { data: profile, error: profileError } = await db.from("profiles").select("role,is_active").eq("id", user.id).maybeSingle();
  if (profileError) {
    console.error("Maps profile lookup failed", { code: profileError.code });
    return { ok: false, response: Response.json({ error: "تعذر التحقق من الحساب الآن. حاول مجددًا." }, { status: 503 }) };
  }
  if (!profile?.is_active) {
    return { ok: false, response: Response.json({ error: "الحساب غير نشط أو لا يمكن التحقق منه." }, { status: 403 }) };
  }
  return { ok: true, context: { db, user: { id: user.id }, profile: profile as MapsProfile } };
}

export async function getAuthorizedMapsOrder(orderId: string): Promise<
  | { ok: true; context: MapsOrderContext }
  | { ok: false; response: Response }
> {
  const auth = await authenticateMapsRequest();
  if (!auth.ok) return auth;
  let adminOrderPermission = auth.context.profile.role === "super_admin";
  let adminDriverPermission = auth.context.profile.role === "super_admin";
  if (auth.context.profile.role === "admin") {
    const [orderPermission, driverPermission] = await Promise.all([
      auth.context.db.rpc("has_staff_permission", { p_permission: "orders.manage" }),
      auth.context.db.rpc("has_staff_permission", { p_permission: "drivers.manage" }),
    ]);
    adminOrderPermission = !orderPermission.error && orderPermission.data === true;
    adminDriverPermission = !driverPermission.error && driverPermission.data === true;
  }
  const { data: order, error } = await auth.context.db.from("orders")
    .select("id,customer_id,vendor_id,local_store_id,delivery_driver_type,driver_id,address_id,status,admin_deleted_at")
    .eq("id", orderId)
    .maybeSingle();
  if (error) {
    console.error("Maps order lookup failed", { code: error.code });
    return { ok: false, response: Response.json({ error: "تعذر تحميل بيانات الطلب الآن. حاول مجددًا." }, { status: 503 }) };
  }
  if (!order || order.admin_deleted_at) {
    return { ok: false, response: Response.json({ error: "الطلب غير متاح." }, { status: 404 }) };
  }
  if (!canAccessMapsOrder({
    userId: auth.context.user.id,
    role: auth.context.profile.role,
    customerId: order.customer_id,
    driverId: order.driver_id,
    adminPermission: adminOrderPermission || (adminDriverPermission && Boolean(order.driver_id) && order.status === "out_for_delivery"),
  })) {
    return { ok: false, response: Response.json({ error: "ليست لديك صلاحية عرض تتبع هذا الطلب." }, { status: 404 }) };
  }
  return { ok: true, context: { ...auth.context, serviceDb: createAdminClient(), order: order as AuthorizedMapsOrder } };
}

const requestTimestamps = new Map<string, number[]>();

export function allowMapsRequest(key: string, limit: number, windowMs: number, minimumIntervalMs = 0) {
  const now = Date.now();
  const timestamps = (requestTimestamps.get(key) ?? []).filter((time) => now - time < windowMs);
  const last = timestamps.at(-1);
  if (timestamps.length >= limit || (last !== undefined && now - last < minimumIntervalMs)) {
    requestTimestamps.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  requestTimestamps.set(key, timestamps);
  if (requestTimestamps.size > 2000) {
    for (const [storedKey, storedTimes] of requestTimestamps) {
      if (!storedTimes.length || now - storedTimes.at(-1)! >= windowMs) requestTimestamps.delete(storedKey);
    }
  }
  return true;
}

export function noStoreJson(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store, max-age=0" } });
}

export function hasSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try { return new URL(origin).host === host; } catch { return false; }
}


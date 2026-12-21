import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { allowMapsRequest, noStoreJson } from "@/lib/maps/request-security";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return noStoreJson({ error: "الطلب غير متاح." }, 404);
  const db = await createClient();
  const { data: { user }, error: authError } = await db.auth.getUser();
  if (authError || !user) return noStoreJson({ error: "سجّل الدخول لعرض بيانات التوصيل." }, 401);
  if (!allowMapsRequest(`driver-photo:${user.id}:${id}`, 30, 60_000, 800)) return noStoreJson({ error: "أعد المحاولة بعد قليل." }, 429);
  const [{ data: profile, error: profileError }, { data: order, error: orderError }] = await Promise.all([
    db.from("profiles").select("role,is_active").eq("id", user.id).maybeSingle(),
    db.from("orders").select("id,customer_id,driver_id,status").eq("id", id).maybeSingle(),
  ]);
  if (profileError || orderError) return noStoreJson({ error: "تعذر التحقق من صلاحية عرض الصورة." }, 503);
  if (!profile?.is_active || !order?.driver_id || order.status !== "out_for_delivery") return noStoreJson({ error: "الصورة متاحة أثناء التوصيل فقط." }, 404);
  let authorized = order.customer_id === user.id || (profile.role === "driver" && order.driver_id === user.id);
  if (profile.role === "admin") {
    const { data, error } = await db.rpc("has_staff_permission", { p_permission: "drivers.manage" });
    authorized ||= !error && data === true;
  } else if (profile.role === "super_admin") authorized = true;
  if (!authorized) return noStoreJson({ error: "ليس لديك صلاحية عرض الصورة." }, 404);
  const admin = createAdminClient();
  if (!admin) return noStoreJson({ error: "خدمة الصور غير جاهزة." }, 503);
  const { data: document, error: documentError } = await admin.from("driver_documents")
    .select("storage_path").eq("applicant_id", order.driver_id).eq("document_type", "profile_photo")
    .order("uploaded_at", { ascending: false }).limit(1).maybeSingle();
  if (documentError) return noStoreJson({ error: "تعذر تحميل صورة السائق." }, 503);
  if (!document) return noStoreJson({ photoUrl: null });
  const { data: signed, error: signedError } = await admin.storage.from("driver-documents").createSignedUrl(document.storage_path, 180);
  if (signedError || !signed?.signedUrl) return noStoreJson({ error: "تعذر إنشاء رابط آمن للصورة." }, 503);
  return noStoreJson({ photoUrl: signed.signedUrl });
}

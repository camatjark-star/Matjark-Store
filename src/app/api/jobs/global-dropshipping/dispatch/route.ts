import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasProviderCapability, type DropshippingCapability, type DropshippingProviderCode } from "@/lib/dropshipping/providers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const capabilityByJobType: Record<string, DropshippingCapability> = {
  provider_sync: "search_products",
  stock_sync: "read_inventory",
  price_sync: "read_product",
  purchase_retry: "create_supplier_order",
  tracking_sync: "read_tracking",
};

function secureEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

function requestLimit(request: Request) {
  const raw = request.headers.get("x-job-limit") || "20";
  const value = Number(raw);
  return Number.isInteger(value) && value >= 1 && value <= 100 ? value : null;
}

export async function POST(request: Request) {
  const configuredSecret = process.env.DROPSHIPPING_JOB_SECRET?.trim() ?? "";
  const suppliedSecret = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!configuredSecret || !secureEqual(suppliedSecret, configuredSecret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const limit = requestLimit(request);
  if (limit === null) return NextResponse.json({ error: "invalid_limit" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "worker_unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });

  const worker = `global-drop-${createHash("sha256").update(crypto.randomUUID()).digest("hex").slice(0, 40)}`;
  const { data: jobs, error: claimError } = await admin.rpc("claim_global_dropshipping_jobs", { p_limit: limit, p_worker: worker });
  if (claimError) {
    console.error("Global dropshipping job claim failed", { code: claimError.code ?? null });
    return NextResponse.json({ error: "claim_failed" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  let blocked = 0;
  for (const job of jobs ?? []) {
    const provider = String(job.provider_id ?? "") as DropshippingProviderCode;
    const capability = capabilityByJobType[String(job.job_type)];
    const supported = capability && Object.hasOwn(capabilityByJobType, String(job.job_type))
      && Object.hasOwn({ aliexpress: true, alibaba: true, dsers: true }, provider)
      && hasProviderCapability(provider, capability);
    const errorCode = supported ? "provider_adapter_not_implemented" : "provider_capability_not_approved";
    const { error } = await admin.rpc("finish_global_dropshipping_job", {
      p_job_id: job.id,
      p_worker: worker,
      p_status: "blocked",
      p_error_code: errorCode,
      p_retry_seconds: 60,
    });
    if (error) {
      console.error("Global dropshipping job completion failed", { code: error.code ?? null });
      return NextResponse.json({ error: "finish_failed", claimed: jobs?.length ?? 0, blocked }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    blocked += 1;
  }

  return NextResponse.json({ claimed: jobs?.length ?? 0, completed: 0, blocked }, { headers: { "Cache-Control": "no-store" } });
}

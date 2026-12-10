import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

function authorized(request:Request) {
  const expected=process.env.PAYMENT_WEBHOOK_RETRY_SECRET||"";
  const supplied=request.headers.get("authorization")?.replace(/^Bearer\s+/i,"")||"";
  return Boolean(expected&&expected.length===supplied.length&&timingSafeEqual(Buffer.from(expected),Buffer.from(supplied)));
}

export async function POST(request:Request) {
  if(!authorized(request)) return NextResponse.json({error:"unauthorized"},{status:401});
  const admin=createAdminClient();
  if(!admin) return NextResponse.json({error:"service_role_not_configured"},{status:503});
  const {data:events,error}=await admin.rpc("claim_payment_webhook_retries",{p_limit:25});
  if(error) return NextResponse.json({error:"retry_claim_failed"},{status:500});
  let processed=0;let rejected=0;let failed=0;
  for(const event of events||[]) {
    const suffix=String(event.provider).toUpperCase().replace(/[^A-Z0-9]/g,"_");
    const methods=(process.env[`PAYMENT_WEBHOOK_${suffix}_METHODS`]||event.provider).split(",").map((value:string)=>value.trim()).filter((value:string)=>["card","stripe","myfatoorah","apple_pay","google_pay"].includes(value));
    const payload=event.event_payload?.data||{};
    try {
      const {data,error:applyError}=await admin.rpc("apply_payment_webhook",{
        p_provider:event.provider,p_event_id:event.event_id,p_body_sha256:event.body_sha256,p_event_type:event.event_type,p_order_id:event.order_id,
        p_payment_reference:event.payment_reference,p_amount:event.amount,p_currency:event.currency,p_success:payload.success===true,
        p_allowed_methods:methods,p_event_payload:event.event_payload,
      });
      if(applyError) throw applyError;
      await admin.from("payment_webhook_events").update({locked_at:null}).eq("id",event.id);
      if(data==="rejected") rejected++; else processed++;
    } catch {
      failed++;
      const attempts=Number(event.attempts)||1;
      await admin.from("payment_webhook_events").update({status:attempts>=8?"rejected":"failed",locked_at:null,last_error:"retry_processing_failed",next_retry_at:new Date(Date.now()+Math.min(3600,30*2**attempts)*1000).toISOString()}).eq("id",event.id);
    }
  }
  return NextResponse.json({claimed:events?.length||0,processed,rejected,failed});
}

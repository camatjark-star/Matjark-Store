import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const PAYMENT_METHODS = new Set(["card", "stripe", "myfatoorah", "apple_pay", "google_pay"]);

type NormalizedEvent = { id:string;type:string;order_id:string;payment_reference:string;amount:number;currency:string;success:boolean };

function secureEqual(left:string,right:string) {
  if (!left || left.length !== right.length) return false;
  return timingSafeEqual(Buffer.from(left),Buffer.from(right));
}

function readEvent(value:unknown):NormalizedEvent|null {
  if (!value || typeof value !== "object") return null;
  const root=value as Record<string,unknown>;
  const data=root.data&&typeof root.data==="object"?root.data as Record<string,unknown>:root;
  const id=typeof root.id==="string"?root.id:"";
  const type=typeof root.type==="string"?root.type:"";
  const status=typeof data.status==="string"?data.status:"";
  const success=type==="payment.succeeded"||status==="succeeded";
  const failed=type==="payment.failed"||status==="failed";
  const amount=Number(data.amount);
  const orderId=typeof data.order_id==="string"?data.order_id:"";
  const reference=typeof data.payment_reference==="string"?data.payment_reference:typeof data.reference==="string"?data.reference:"";
  const currency=typeof data.currency==="string"?data.currency.toUpperCase():"";
  if (!id||id.length>200||!((success&&type==="payment.succeeded")||(failed&&type==="payment.failed"))||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(orderId)||!reference||reference.length>200||!Number.isFinite(amount)||amount<=0||amount>1_000_000_000||! /^[A-Z]{3}$/.test(currency)) return null;
  return {id,type,order_id:orderId,payment_reference:reference,amount,currency,success};
}

function providerConfig(provider:string) {
  const suffix=provider.toUpperCase().replace(/[^A-Z0-9]/g,"_");
  const secret=process.env[`PAYMENT_WEBHOOK_${suffix}_SECRET`]||"";
  const methods=(process.env[`PAYMENT_WEBHOOK_${suffix}_METHODS`]||provider).split(",").map(value=>value.trim()).filter(value=>PAYMENT_METHODS.has(value));
  return {secret,methods};
}

export async function POST(request:Request,context:{params:Promise<{provider:string}>}) {
  const {provider}=await context.params;
  if (!/^[a-z0-9_-]{2,40}$/.test(provider)||process.env.PAYMENT_WEBHOOKS_ENABLED!=="true") return NextResponse.json({error:"provider_unavailable"},{status:404});
  const {secret,methods}=providerConfig(provider);
  if (!secret||!methods.length) return NextResponse.json({error:"provider_not_configured"},{status:503});
  const timestamp=request.headers.get("x-matjark-timestamp")||"";
  const supplied=(request.headers.get("x-matjark-signature")||"").replace(/^sha256=/i,"").toLowerCase();
  if (!/^\d{10}$/.test(timestamp)||Math.abs(Date.now()/1000-Number(timestamp))>300||! /^[0-9a-f]{64}$/.test(supplied)) return NextResponse.json({error:"invalid_signature_headers"},{status:401});
  const raw=await request.text();
  if (raw.length>256_000) return NextResponse.json({error:"payload_too_large"},{status:413});
  const expected=createHmac("sha256",secret).update(`${timestamp}.${raw}`).digest("hex");
  if (!secureEqual(expected,supplied)) return NextResponse.json({error:"invalid_signature"},{status:401});
  let parsed:unknown;
  try { parsed=JSON.parse(raw); } catch { return NextResponse.json({error:"invalid_json"},{status:400}); }
  const event=readEvent(parsed);
  if (!event) return NextResponse.json({error:"unsupported_event"},{status:400});
  const admin=createAdminClient();
  if (!admin) return NextResponse.json({error:"service_role_not_configured"},{status:503});
  const bodyHash=createHash("sha256").update(raw).digest("hex");
  const normalized={id:event.id,type:event.type,data:{order_id:event.order_id,payment_reference:event.payment_reference,amount:event.amount,currency:event.currency,success:event.success}};
  try {
    const {data,error}=await admin.rpc("apply_payment_webhook",{
      p_provider:provider,p_event_id:event.id,p_body_sha256:bodyHash,p_event_type:event.type,p_order_id:event.order_id,
      p_payment_reference:event.payment_reference,p_amount:event.amount,p_currency:event.currency,p_success:event.success,
      p_allowed_methods:methods,p_event_payload:normalized,
    });
    if(error) throw error;
    if(data==="rejected") return NextResponse.json({received:true,accepted:false},{status:200});
    return NextResponse.json({received:true,duplicate:data==="duplicate"},{status:200});
  } catch {
    const delaySeconds=30;
    await admin.from("payment_webhook_events").upsert({
      provider,event_id:event.id,body_sha256:bodyHash,event_type:event.type,order_id:event.order_id,
      payment_reference:event.payment_reference,amount:event.amount,currency:event.currency,payment_status:event.success?"paid":"failed",
      event_payload:normalized,status:"failed",attempts:1,next_retry_at:new Date(Date.now()+delaySeconds*1000).toISOString(),locked_at:null,last_error:"processing_failed",
    },{onConflict:"provider,event_id",ignoreDuplicates:true});
    await admin.from("payment_webhook_events").update({status:"failed",locked_at:null,last_error:"processing_failed",next_retry_at:new Date(Date.now()+delaySeconds*1000).toISOString()}).eq("provider",provider).eq("event_id",event.id).eq("body_sha256",bodyHash).neq("status","processed");
    return NextResponse.json({error:"processing_failed"},{status:500});
  }
}

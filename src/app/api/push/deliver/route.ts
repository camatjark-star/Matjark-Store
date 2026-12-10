import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { sendNotification, setVapidDetails } from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchPushBatch } from "@/lib/push-delivery";

export const runtime = "nodejs";

function authorized(request:Request) {
  const expected=process.env.PUSH_DELIVERY_SECRET||"";
  const supplied=request.headers.get("authorization")?.replace(/^Bearer\s+/i,"")||"";
  return Boolean(expected&&expected.length===supplied.length&&timingSafeEqual(Buffer.from(supplied),Buffer.from(expected)));
}

export async function POST(request:Request) {
  if(!authorized(request)) return NextResponse.json({error:"unauthorized"},{status:401});
  const publicKey=process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY||"";
  const privateKey=process.env.VAPID_PRIVATE_KEY||"";
  const subject=process.env.VAPID_SUBJECT||"";
  if(!publicKey||!privateKey||!/^mailto:.+/.test(subject)) return NextResponse.json({error:"vapid_not_configured"},{status:503});
  const admin=createAdminClient();
  if(!admin) return NextResponse.json({error:"service_role_not_configured"},{status:503});
  setVapidDetails(subject,publicKey,privateKey);
  try {
    return NextResponse.json(await dispatchPushBatch(admin,(subscription,payload)=>sendNotification(subscription,payload,{TTL:3600})));
  } catch {
    return NextResponse.json({error:"push_outbox_unavailable"},{status:500});
  }
}

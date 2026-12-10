import type { SupabaseClient } from "@supabase/supabase-js";

type PayloadMap=Record<string,string>;
type Subscription={id:string;endpoint:string;p256dh:string;auth:string};
type QueueItem={id:number;notification_id:string;user_id:string;attempts:number};
type Notification={title:PayloadMap;body:PayloadMap;data:Record<string,unknown>|null};
type Sender=(subscription:{endpoint:string;keys:{p256dh:string;auth:string}},payload:string)=>Promise<unknown>;

export async function dispatchPushBatch(admin:SupabaseClient,send:Sender,limit=50) {
  const {error:cleanupError}=await admin.from("web_push_subscriptions").delete().lt("expiration_time",new Date().toISOString());
  const {data:batch,error}=await admin.rpc("claim_push_delivery_batch",{p_limit:limit});
  if(error) throw new Error("Push outbox claim failed");
  let delivered=0;let retried=0;let expired=0;
  for(const item of (batch||[]) as QueueItem[]) {
    const [{data:notification},{data:subscriptions}]=await Promise.all([
      admin.from("notifications").select("title,body,data").eq("id",item.notification_id).maybeSingle(),
      admin.from("web_push_subscriptions").select("id,endpoint,p256dh,auth").eq("user_id",item.user_id),
    ]);
    if(!notification||!subscriptions?.length) {
      await admin.from("push_delivery_outbox").update({status:"delivered",delivered_at:new Date().toISOString(),locked_at:null}).eq("id",item.id);
      delivered++;continue;
    }
    const row=notification as Notification;
    const data=row.data&&typeof row.data==="object"?row.data:{};
    const payload=JSON.stringify({
      title:row.title.en||row.title.ar||"Matjark",body:row.body.en||row.body.ar||"You have a new notification.",
      url:typeof data.href==="string"&&data.href.startsWith("/")?data.href:"/account/notifications",notificationId:item.notification_id,
    });
    let failure:string|null=null;let sent=0;
    for(const sub of subscriptions as Subscription[]) {
      try {
        await send({endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth}},payload);
        await admin.from("web_push_subscriptions").update({last_success_at:new Date().toISOString()}).eq("id",sub.id);
        sent++;
      } catch(cause) {
        const status=(cause as {statusCode?:number}).statusCode;
        if(status===404||status===410) { await admin.from("web_push_subscriptions").delete().eq("id",sub.id);expired++; }
        else failure=cause instanceof Error?cause.message.slice(0,500):"Push provider error";
      }
    }
    if(sent||!failure) {
      await admin.from("push_delivery_outbox").update({status:"delivered",delivered_at:new Date().toISOString(),locked_at:null,last_error:null}).eq("id",item.id);delivered++;
    } else {
      const dead=item.attempts>=6;const delayMinutes=Math.min(60,2**Math.min(item.attempts,6));
      await admin.from("push_delivery_outbox").update({status:dead?"dead":"pending",locked_at:null,next_attempt_at:new Date(Date.now()+delayMinutes*60_000).toISOString(),last_error:failure}).eq("id",item.id);
      if(!dead)retried++;
    }
  }
  return {claimed:(batch||[]).length,delivered,retried,expired,cleanup_ok:!cleanupError};
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());
import { dispatchPushBatch } from "../../src/lib/push-delivery";

function isolatedAdmin(){
  if(process.env.MATJARK_RUN_LOCAL_E2E!=="1")throw new Error("Push delivery tests require MATJARK_RUN_LOCAL_E2E=1.");
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL||"";const parsed=new URL(url);
  if(!["localhost","127.0.0.1","::1"].includes(parsed.hostname)||parsed.port!=="54321")throw new Error("Push tests only run against the isolated local Supabase instance on port 54321.");
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY||"";if(!key)throw new Error("Local service key is missing.");
  return createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
}

test("push outbox removes 410 endpoints and retries temporary delivery failures",async()=>{
  const admin=isolatedAdmin();const prefix=`push-${randomUUID()}`;
  async function createRecipient(label:string){
    const email=`${prefix}-${label}@example.test`;const password=`P-${randomUUID()}!`;
    const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true});assert.ifError(error);
    return data.user.id;
  }
  async function enqueue(userId:string,label:string){
    const endpoint=`https://push.invalid/${prefix}/${label}`;
    const {error:subscriptionError}=await admin.from("web_push_subscriptions").insert({user_id:userId,endpoint,p256dh:Buffer.alloc(32,5).toString("base64url"),auth:Buffer.alloc(16,8).toString("base64url")});assert.ifError(subscriptionError);
    const {data:notification,error}=await admin.from("notifications").insert({user_id:userId,title:{en:"Integration test",ar:"اختبار"},body:{en:"Push body",ar:"نص"},data:{href:"/account/notifications"}}).select("id").single();assert.ifError(error);
    const {data:outbox,error:outboxError}=await admin.from("push_delivery_outbox").select("id,status").eq("notification_id",notification.id).single();assert.ifError(outboxError);
    return {endpoint,notificationId:notification.id,outboxId:outbox.id};
  }

  const expiredUser=await createRecipient("expired");const expired=await enqueue(expiredUser,"410");
  assert.ifError((await admin.from("push_delivery_outbox").update({next_attempt_at:"2000-01-01T00:00:00.000Z"}).eq("id",expired.outboxId)).error);
  const expiredResult=await dispatchPushBatch(admin,async()=>{const error=Object.assign(new Error("gone"),{statusCode:410});throw error;},1);
  assert.ok(expiredResult.expired>=1);
  const {data:deleted,error:deletedError}=await admin.from("web_push_subscriptions").select("id").eq("endpoint",expired.endpoint);assert.ifError(deletedError);assert.equal(deleted?.length,0);
  const {data:delivered,error:deliveredError}=await admin.from("push_delivery_outbox").select("status").eq("id",expired.outboxId).single();assert.ifError(deliveredError);assert.equal(delivered.status,"dead");
  const {data:expiredAttempt,error:expiredAttemptError}=await admin.from("push_delivery_attempts").select("status").eq("notification_id",expired.notificationId).single();assert.ifError(expiredAttemptError);assert.equal(expiredAttempt.status,"expired");

  const retryUser=await createRecipient("retry");const retry=await enqueue(retryUser,"503");
  assert.ifError((await admin.from("push_delivery_outbox").update({next_attempt_at:"2000-01-01T00:00:00.000Z"}).eq("id",retry.outboxId)).error);
  const retryResult=await dispatchPushBatch(admin,async()=>{const error=Object.assign(new Error("temporary provider outage"),{statusCode:503});throw error;},1);
  assert.ok(retryResult.retried>=1);
  const {data:pending,error:pendingError}=await admin.from("push_delivery_outbox").select("status,attempts,next_attempt_at,last_error").eq("id",retry.outboxId).single();assert.ifError(pendingError);
  assert.equal(pending.status,"pending");assert.equal(pending.attempts,1);assert.ok(new Date(pending.next_attempt_at).getTime()>Date.now());assert.equal(pending.last_error,"temporary provider outage");

  const partialUser=await createRecipient("partial");const partial=await enqueue(partialUser,"first");
  const secondEndpoint=`https://push.invalid/${prefix}/second`;
  assert.ifError((await admin.from("web_push_subscriptions").insert({user_id:partialUser,endpoint:secondEndpoint,p256dh:Buffer.alloc(32,6).toString("base64url"),auth:Buffer.alloc(16,9).toString("base64url")})).error);
  assert.ifError((await admin.from("push_delivery_outbox").update({next_attempt_at:"2000-01-01T00:00:00.000Z"}).eq("id",partial.outboxId)).error);
  let firstEndpointSends=0;let secondEndpointSends=0;
  const partialFirst=await dispatchPushBatch(admin,async(subscription)=>{
    if(subscription.endpoint===partial.endpoint){firstEndpointSends++;return;}
    secondEndpointSends++;throw Object.assign(new Error("temporary provider outage"),{statusCode:503});
  },1);
  assert.equal(partialFirst.retried,1);assert.equal(firstEndpointSends,1);assert.equal(secondEndpointSends,1);
  const {data:attemptRows,error:attemptRowsError}=await admin.from("push_delivery_attempts").select("status").eq("notification_id",partial.notificationId);assert.ifError(attemptRowsError);
  assert.deepEqual((attemptRows||[]).map(row=>row.status).sort(),["delivered","failed"]);
  assert.ifError((await admin.from("push_delivery_outbox").update({next_attempt_at:"2000-01-01T00:00:00.000Z"}).eq("id",partial.outboxId)).error);
  const partialSecond=await dispatchPushBatch(admin,async(subscription)=>{
    if(subscription.endpoint===partial.endpoint){firstEndpointSends++;throw new Error("successful devices must not be retried");}
    secondEndpointSends++;
  },1);
  assert.equal(partialSecond.delivered,1);assert.equal(firstEndpointSends,1);assert.equal(secondEndpointSends,2);
  const {data:partialOutbox,error:partialOutboxError}=await admin.from("push_delivery_outbox").select("status").eq("id",partial.outboxId).single();assert.ifError(partialOutboxError);assert.equal(partialOutbox.status,"delivered");
});

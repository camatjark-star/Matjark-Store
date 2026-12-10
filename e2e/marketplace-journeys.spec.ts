import { test, expect, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createHmac, randomUUID } from "node:crypto";

let admin:SupabaseClient;
let fixtures:{prefix:string;password:string;customer:{id:string;email:string};merchant:{id:string;email:string};staff:{id:string;email:string};vendorId:string;orderId:string;invoiceId:string;retryOrderId:string;retryPaymentId:string;backfillOrderId:string;adminTicketSubject:string};

async function noError(error:{message:string}|null, label:string){if(error)throw new Error(`${label}: ${error.message}`);}
async function user(role:"customer"|"vendor"|"admin",prefix:string,password:string){
  const email=`${prefix}-${role}@example.test`;
  const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{full_name:`Browser ${role}`}});
  noError(error,`create ${role}`);
  if(!data.user)throw new Error(`Missing ${role} user.`);
  noError((await admin.from("profiles").update({role,staff_permissions_enforced:role==="admin"}).eq("id",data.user.id)).error,`set ${role} role`);
  return {id:data.user.id,email};
}
async function makeOrder(customerId:string,vendorId:string){
  const id=randomUUID();
  noError((await admin.from("orders").insert({id,order_number:`E2E-${randomUUID().slice(0,8)}`,customer_id:customerId,vendor_id:vendorId,status:"pending",payment_method:"stripe",subtotal:100,discount_amount:0,total_amount:100})).error,"create browser order");
  noError((await admin.from("order_items").insert({order_id:id,product_name:{ar:"منتج اختبار",en:"Browser test item"},quantity:1,unit_price:100,tax_amount:0,discount_amount:0,total_amount:100})).error,"create invoice line");
  const {data:invoice,error}=await admin.from("invoices").select("id").eq("order_id",id).single();noError(error,"create invoice");if(!invoice)throw new Error("Invoice trigger did not create an invoice.");
  const paymentId=randomUUID();noError((await admin.from("payments").insert({id:paymentId,order_id:id,method:"stripe",amount:100,currency:"EGP",status:"pending"})).error,"create payment");
  return {id,invoiceId:invoice.id,paymentId};
}
async function login(page:Page,email:string,password:string){
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator("form").filter({has:page.locator('input[name="email"]')}).locator("button").click();
  await expect(page).not.toHaveURL(/\/login/,{timeout:30_000}).catch(async()=>{
    const message=await page.locator('[role="status"]').textContent().catch(()=>"");
    throw new Error(`Browser login did not complete for ${email}; form status: ${message?.trim()||"none"}`);
  });
}
function assertLocalConfig(){
  if(process.env.MATJARK_RUN_LOCAL_E2E!=="1")throw new Error("Local E2E opt-in missing.");
  const url=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL||"");if(!["127.0.0.1","localhost","::1"].includes(url.hostname)||url.port!=="55421")throw new Error("Refusing non-isolated database.");
  if(!process.env.SUPABASE_SERVICE_ROLE_KEY)throw new Error("Service role key missing.");
}

test.describe.configure({mode:"serial"});
test.beforeAll(async()=>{
  assertLocalConfig();
  admin=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{autoRefreshToken:false,persistSession:false}});
  const prefix=`browser-${randomUUID()}`;const password=`M4tjark-${randomUUID()}!`;
  const customer=await user("customer",prefix,password);const merchant=await user("vendor",prefix,password);const staff=await user("admin",prefix,password);
  const vendorId=randomUUID();
  noError((await admin.from("vendors").insert({id:vendorId,owner_id:merchant.id,business_name:`Browser Store ${prefix}`,owner_name:"Browser Merchant",phone:"01000000000",email:merchant.email,commercial_register:prefix,tax_number:prefix,store_address:"Local browser test",national_id_front_url:"fixture-front",national_id_back_url:"fixture-back",status:"approved",is_open:true})).error,"create merchant store");
  noError((await admin.from("staff_permission_grants").insert(["commissions.manage","support.manage","settlements.manage","payments.manage","orders.manage"].map(permission_key=>({profile_id:staff.id,permission_key})))).error,"grant scoped staff permissions");
  const order=await makeOrder(customer.id,vendorId);const retryOrder=await makeOrder(customer.id,vendorId);
  noError((await admin.from("merchant_ledger_entries").insert({vendor_id:vendorId,entry_type:"adjustment",gross_amount:1000,net_amount:1000,currency:"EGP",reference:prefix,notes:"Browser E2E fixture",created_by:staff.id})).error,"seed local settlement balance");
  const backfillOrderId=randomUUID();
  noError((await admin.from("orders").insert({id:backfillOrderId,order_number:`E2E-BACKFILL-${randomUUID().slice(0,8)}`,customer_id:customer.id,vendor_id:vendorId,status:"delivered",delivered_at:new Date(Date.now()-14*86400000).toISOString(),payment_method:"cash",subtotal:200,discount_amount:0,total_amount:200,payment_status:"paid"})).error,"create historical delivered order without ledger entry");
  const adminTicketSubject=`Browser admin review ${prefix}`;
  const adminTicket=await admin.from("support_tickets").insert({requester_id:customer.id,requester_role:"customer",subject:adminTicketSubject,category:"orders"}).select("id").single();noError(adminTicket.error,"seed admin support review ticket");
  if(!adminTicket.data)throw new Error("Support review ticket was not created.");
  noError((await admin.from("support_messages").insert({ticket_id:adminTicket.data.id,author_id:customer.id,body:"Please review this seeded support request."})).error,"seed support message");
  fixtures={prefix,password,customer,merchant,staff,vendorId,orderId:order.id,invoiceId:order.invoiceId,retryOrderId:retryOrder.id,retryPaymentId:retryOrder.paymentId,backfillOrderId,adminTicketSubject};
});

test.beforeEach(async({page})=>{await page.emulateMedia({reducedMotion:"reduce"});});

test("customer signs in, manages orders, opens support, uploads a file, and downloads an archived invoice",async({page,baseURL})=>{
  await login(page,fixtures.customer.email,fixtures.password);
  await page.goto("/account/orders");await expect(page.locator("main").first()).toBeVisible();
  await page.goto("/account/support");
  const create=page.locator("form").filter({has:page.locator('input[name="subject"]')});
  await create.locator('input[name="subject"]').fill(`Browser support ${fixtures.prefix}`);
  await create.locator('textarea[name="message"]').fill("Please help with this browser test order.");
  await create.locator("button").click();
  await expect(page.getByText(`Browser support ${fixtures.prefix}`)).toBeVisible();
  const customerTicket=page.locator("article").filter({hasText:`Browser support ${fixtures.prefix}`});
  const reply=customerTicket.locator("form").filter({has:page.locator('input[type="file"]')});
  await reply.locator('textarea[name="message"]').fill("Attached supporting detail.");
  await reply.locator('input[type="file"]').setInputFiles({name:"details.txt",mimeType:"text/plain",buffer:Buffer.from("Browser attachment proof")});
  await reply.locator("button").click();
  await expect(page.getByText("Attached supporting detail.")).toBeVisible();
  const attachmentHref=await customerTicket.locator("a[href]").last().getAttribute("href");
  if(!attachmentHref)throw new Error("Signed customer attachment link was not rendered.");
  const attachmentDownload=await page.request.get(attachmentHref);expect(attachmentDownload.status()).toBe(200);
  expect(attachmentDownload.headers()["content-type"]).toContain("text/plain");
  await page.goto(`/account/orders/${fixtures.orderId}/invoice`);
  await expect(page.getByText(/رقم الفاتورة|Invoice number/).first()).toBeVisible();
  const download=await page.request.get(`${baseURL}/api/invoices/${fixtures.invoiceId}/download`);
  expect(download.status()).toBe(200);
  expect(download.headers()["content-type"]).toContain("application/pdf");
  const archive=await admin.from("invoices").select("pdf_storage_path,pdf_sha256,archived_at").eq("id",fixtures.invoiceId).single();
  noError(archive.error,"read archived invoice");if(!archive.data)throw new Error("Archive row missing.");expect(archive.data.pdf_storage_path).toBeTruthy();expect(archive.data.pdf_sha256).toMatch(/^[0-9a-f]{64}$/);expect(archive.data.archived_at).toBeTruthy();
  const push={endpoint:`https://push.invalid/${fixtures.prefix}`,expirationTime:null,keys:{p256dh:Buffer.alloc(32,7).toString("base64url"),auth:Buffer.alloc(16,9).toString("base64url")}};
  const subscription=await page.evaluate(async(value)=>{const response=await fetch("/api/push/subscriptions",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(value)});return response.status;},push);
  expect(subscription).toBe(201);
  const saved=await admin.from("web_push_subscriptions").select("id").eq("user_id",fixtures.customer.id).eq("endpoint",push.endpoint).single();noError(saved.error,"save browser push subscription");
  const notification=await admin.from("notifications").insert({user_id:fixtures.customer.id,title:{en:"E2E outbox",ar:"اختبار"},body:{en:"Notification outbox test",ar:"اختبار"},data:{href:"/account/notifications"}}).select("id").single();noError(notification.error,"enqueue browser notification");
  if(!notification.data)throw new Error("Notification insert returned no row.");const queued=await admin.from("push_delivery_outbox").select("id").eq("notification_id",notification.data.id).single();noError(queued.error,"notification was durably queued for push delivery");
  await mobileViewportCheck(page);
});

test("merchant accesses only merchant operations and its own invoice",async({page,baseURL})=>{
  await login(page,fixtures.merchant.email,fixtures.password);
  await page.goto("/merchant/finances");await expect(page.locator("main").first()).toBeVisible();
  await expect(page.getByText(fixtures.prefix).first()).toBeVisible();
  await page.goto("/merchant/orders");await expect(page.locator("main").first()).toBeVisible();
  await page.goto(`/merchant/orders/${fixtures.orderId}/invoice`);await expect(page.getByText(/رقم الفاتورة|Invoice number/).first()).toBeVisible();
  const download=await page.request.get(`${baseURL}/api/invoices/${fixtures.invoiceId}/download`);expect(download.status()).toBe(200);expect(download.headers()["content-type"]).toContain("application/pdf");
  await page.goto(`/admin/settlements`);await expect(page).toHaveURL(/\/account\?denied=admin/);
  await mobileViewportCheck(page);
});

test("scoped administrator manages commissions, records a payout, reviews support, and processes signed payment events",async({page,baseURL})=>{
  await login(page,fixtures.staff.email,fixtures.password);
  await page.goto("/admin/commissions");await expect(page.locator("main").first()).toBeVisible();
  const commission=page.locator("form").filter({has:page.locator('input[name="rate_percent"]')});
  await commission.locator('select[name="vendor_id"]').selectOption(fixtures.vendorId);
  await commission.locator('input[name="rate_percent"]').fill("4.5");
  await commission.locator("button").click();await expect(page).toHaveURL(/saved=1/);
  await page.goto("/admin/settlements");
  const settlement=page.locator("form").filter({has:page.locator('select[name="method"]')});
  await settlement.locator('select[name="vendor_id"]').selectOption(fixtures.vendorId);
  await settlement.locator('input[name="amount"]').fill("10");
  await settlement.locator("button").click();await expect(page).toHaveURL(/saved=1/);
  const pending=await admin.from("merchant_settlements").select("id").eq("vendor_id",fixtures.vendorId).eq("status","pending").order("created_at",{ascending:false}).limit(1).single();
  noError(pending.error,"find this browser payout");if(!pending.data)throw new Error("Pending payout not found.");
  const confirm=page.locator("form").filter({has:page.locator(`input[name="settlement_id"][value="${pending.data.id}"]`)});
  await confirm.locator('input[name="transfer_reference"]').fill(`E2E-${fixtures.prefix.slice(-12)}`);
  await confirm.getByRole("button",{name:"تأكيد التحويل"}).click({force:true});await expect(page).toHaveURL(/confirmed=1/);
  await page.goto("/admin/settlements");
  const backfill=page.locator("form").filter({has:page.locator('input[name="fallback_rate"]')});
  await backfill.locator('select[name="vendor_id"]').selectOption(fixtures.vendorId);
  await backfill.locator('input[name="fallback_rate"]').fill("5");
  await backfill.locator("button").click();await expect(page).toHaveURL(/backfill=/);
  await expect(page.getByText(/Staged 1/)).toBeVisible();
  await page.getByRole("button",{name:"Post this preview to the merchant ledger"}).click();
  await expect(page).toHaveURL(/backfilled=1/);
  const backfilled=await admin.from("merchant_ledger_entries").select("order_id,gross_amount,commission_amount,net_amount").eq("order_id",fixtures.backfillOrderId).single();
  noError(backfilled.error,"verify historical ledger backfill");if(!backfilled.data)throw new Error("Backfill did not create the ledger entry.");
  expect(Number(backfilled.data.gross_amount)).toBe(200);expect(Number(backfilled.data.commission_amount)).toBe(10);expect(Number(backfilled.data.net_amount)).toBe(190);
  await page.goto("/admin/support?status=all");await expect(page.getByText(fixtures.adminTicketSubject)).toBeVisible();
  const supportCard=page.locator("article").filter({hasText:fixtures.adminTicketSubject});
  const staffReply=supportCard.locator("form").filter({has:page.locator('input[type="file"]')});
  await staffReply.locator('textarea[name="message"]').fill("Private staff attachment review.");
  await staffReply.locator('input[name="internal"]').check();
  await staffReply.locator('input[type="file"]').setInputFiles({name:"staff-note.txt",mimeType:"text/plain",buffer:Buffer.from("Internal attachment")});
  await staffReply.locator("button").click();await expect(page.getByText("Private staff attachment review.").first()).toBeVisible();
  await page.goto(`/admin/orders/${fixtures.orderId}/invoice`);await expect(page.getByText(/رقم الفاتورة|Invoice number/).first()).toBeVisible();
  const pdf=await page.request.get(`${baseURL}/api/invoices/${fixtures.invoiceId}/download`);expect(pdf.status()).toBe(200);
  await verifyWebhook(baseURL!);
  await mobileViewportCheck(page);
});

async function verifyWebhook(baseURL:string){
  const secret=process.env.PAYMENT_WEBHOOK_STRIPE_SECRET!;
  const event={id:`evt-${fixtures.prefix}`,type:"payment.succeeded",data:{order_id:fixtures.orderId,payment_reference:`ref-${fixtures.prefix}`,amount:100,currency:"EGP",status:"succeeded"}};
  const raw=JSON.stringify(event);const timestamp=Math.floor(Date.now()/1000).toString();
  const signature=createHmac("sha256",secret).update(`${timestamp}.${raw}`).digest("hex");
  const invalid=await fetch(`${baseURL}/api/payments/webhook/stripe`,{method:"POST",headers:{"content-type":"application/json","x-matjark-timestamp":timestamp,"x-matjark-signature":"0".repeat(64)},body:raw});expect(invalid.status).toBe(401);
  const send=()=>fetch(`${baseURL}/api/payments/webhook/stripe`,{method:"POST",headers:{"content-type":"application/json","x-matjark-timestamp":timestamp,"x-matjark-signature":signature},body:raw});
  const first=await send();expect(first.status).toBe(200);
  const replay=await send();expect(replay.status).toBe(200);expect((await replay.json()).duplicate).toBe(true);
  const payment=await admin.from("payments").select("status,provider_reference").eq("order_id",fixtures.orderId).single();noError(payment.error,"verify webhook payment");if(!payment.data)throw new Error("Payment missing after webhook.");expect(payment.data.status).toBe("paid");expect(payment.data.provider_reference).toBe(`ref-${fixtures.prefix}`);
  const order=await admin.from("orders").select("payment_status").eq("id",fixtures.orderId).single();noError(order.error,"verify webhook order");if(!order.data)throw new Error("Order missing after webhook.");expect(order.data.payment_status).toBe("paid");
  const retryEvent={id:`evt-retry-${fixtures.prefix}`,type:"payment.succeeded",data:{order_id:fixtures.retryOrderId,payment_reference:`retry-ref-${fixtures.prefix}`,amount:100,currency:"EGP",status:"succeeded"}};
  const retryRaw=JSON.stringify(retryEvent);const retryHash=(await import("node:crypto")).createHash("sha256").update(retryRaw).digest("hex");
  const normalized={id:retryEvent.id,type:retryEvent.type,data:{...retryEvent.data,success:true}};
  noError((await admin.from("payment_webhook_events").insert({provider:"stripe",event_id:retryEvent.id,body_sha256:retryHash,event_type:retryEvent.type,order_id:fixtures.retryOrderId,payment_reference:retryEvent.data.payment_reference,amount:100,currency:"EGP",payment_status:"paid",event_payload:normalized,status:"failed",attempts:1,next_retry_at:new Date(Date.now()-1000).toISOString()})).error,"seed failed event for retry test");
  const retried=await fetch(`${baseURL}/api/payments/webhook-retries`,{method:"POST",headers:{authorization:`Bearer ${process.env.PAYMENT_WEBHOOK_RETRY_SECRET}`}});expect(retried.status).toBe(200);expect((await retried.json()).processed).toBe(1);
  const retryPayment=await admin.from("payments").select("status").eq("order_id",fixtures.retryOrderId).single();noError(retryPayment.error,"verify webhook retry");if(!retryPayment.data)throw new Error("Retry payment missing.");expect(retryPayment.data.status).toBe("paid");
}

async function mobileViewportCheck(page:Page){
  if(await page.evaluate(()=>window.innerWidth<600)) expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(2);
}

import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
if (process.env.MATJARK_RUN_LOCAL_E2E !== "1") throw new Error("Set MATJARK_RUN_LOCAL_E2E=1 to enable isolated local workflow tests.");
const parsedUrl = new URL(url);
const localSupabasePort = process.env.MATJARK_LOCAL_SUPABASE_PORT || "54321";
if (!new Set(["localhost", "127.0.0.1", "::1"]).has(parsedUrl.hostname) || parsedUrl.port !== localSupabasePort) {
  throw new Error(`E2E script is restricted to the isolated Supabase API on localhost:${localSupabasePort}.`);
}
if (!publishableKey || !serviceRoleKey) throw new Error("Local Supabase publishable and service role keys are required.");

const admin = createClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
const testPassword = `M4tjark-E2E-${randomUUID()}!`;
const testPrefix = `workflow-${randomUUID()}`;

function assert(condition, description) {
  if (!condition) throw new Error(`E2E assertion failed: ${description}`);
  console.log(`PASS ${description}`);
}

function requireNoError(error, description) {
  if (error) throw new Error(`${description}: ${error.message}`);
}

async function createTestUser(label, role) {
  const email = `${testPrefix}-${label}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: testPassword,
    email_confirm: true,
    user_metadata: { full_name: `E2E ${label}` },
  });
  requireNoError(error, `Create ${label} test account`);
  const userId = data.user.id;
  const { error: roleError } = await admin.from("profiles").update({ role }).eq("id", userId);
  requireNoError(roleError, `Set ${label} test role`);
  const client = createClient(url, publishableKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { error: signInError } = await client.auth.signInWithPassword({ email, password: testPassword });
  requireNoError(signInError, `Sign in ${label} test account`);
  return { client, userId, email };
}

const customer = await createTestUser("customer", "customer");
const merchant = await createTestUser("merchant", "vendor");
const staff = await createTestUser("staff", "admin");
const vendorId = randomUUID();
const orderId = randomUUID();
const ruleId = randomUUID();

requireNoError((await admin.from("profiles").update({ staff_permissions_enforced: true }).eq("id", staff.userId)).error, "Enforce scoped staff access");
requireNoError((await admin.from("staff_permission_grants").insert([
  { profile_id: staff.userId, permission_key: "commissions.manage" },
  { profile_id: staff.userId, permission_key: "support.manage" },
  { profile_id: staff.userId, permission_key: "settlements.manage" },
])).error, "Grant test staff permissions");

requireNoError((await admin.from("vendors").insert({
  id: vendorId,
  owner_id: merchant.userId,
  business_name: `E2E Store ${testPrefix}`,
  owner_name: "E2E Merchant",
  phone: "01000000000",
  email: merchant.email,
  commercial_register: testPrefix,
  tax_number: testPrefix,
  store_address: "Local workflow test",
  national_id_front_url: "test-front",
  national_id_back_url: "test-back",
  status: "approved",
  is_open: true,
})).error, "Create isolated approved test store");
requireNoError((await admin.from("orders").insert({
  id: orderId,
  order_number: `E2E-${randomUUID().slice(0, 8)}`,
  customer_id: customer.userId,
  vendor_id: vendorId,
  status: "pending",
  subtotal: 1000,
  discount_amount: 100,
  total_amount: 900,
})).error, "Create isolated customer order");

const { error: commissionError } = await staff.client.from("commission_rules").insert({
  id: ruleId,
  vendor_id: vendorId,
  rate_percent: 10,
  starts_at: new Date(Date.now() - 60_000).toISOString(),
  created_by: staff.userId,
});
requireNoError(commissionError, "Scoped staff creates commission rule through authenticated PostgREST");

for (const status of ["accepted", "preparing", "ready", "out_for_delivery", "delivered"]) {
  const { error } = await merchant.client.rpc("transition_order_status", { p_order_id: orderId, p_status: status });
  requireNoError(error, `Merchant completes order status transition to ${status}`);
}
const { data: accruals, error: accrualError } = await merchant.client.from("merchant_ledger_entries")
  .select("commission_amount,net_amount,commission_rate")
  .eq("order_id", orderId);
requireNoError(accrualError, "Merchant reads its ledger via authenticated PostgREST");
assert(accruals?.length === 1 && Number(accruals[0].commission_amount) === 90 && Number(accruals[0].net_amount) === 810, "Delivery accrues one discounted-net ledger entry");
assert(Number(accruals[0].commission_rate) === 10, "Ledger snapshots the active commission rate");

const customerTicketKey = randomUUID();
const customerTicketInput = {
  p_requester_role: "customer",
  p_vendor_id: null,
  p_order_id: orderId,
  p_subject: "E2E customer order support",
  p_category: "orders",
  p_body: "Please help with my order.",
  p_idempotency_key: customerTicketKey,
};
const [customerTicketFirst, customerTicketRetry] = await Promise.all([
  customer.client.rpc("create_support_ticket", customerTicketInput),
  customer.client.rpc("create_support_ticket", customerTicketInput),
]);
requireNoError(customerTicketFirst.error, "Customer opens an order-scoped support ticket");
requireNoError(customerTicketRetry.error, "Concurrent retry of the same ticket operation succeeds");
assert(customerTicketFirst.data === customerTicketRetry.data, "Concurrent ticket requests with one key return the same ticket");
const customerTicketId = customerTicketFirst.data;
const customerTicketRows = await admin.from("support_tickets").select("id").eq("requester_id", customer.userId).eq("idempotency_key", customerTicketKey);
requireNoError(customerTicketRows.error, "Count idempotent ticket rows");
assert(customerTicketRows.data?.length === 1, "Concurrent ticket requests create one database row");
const { data: merchantTicketId, error: merchantTicketError } = await merchant.client.rpc("create_support_ticket", {
  p_requester_role: "vendor",
  p_vendor_id: vendorId,
  p_order_id: null,
  p_subject: "E2E merchant support",
  p_category: "account",
  p_body: "Please help with my store.",
  p_idempotency_key: randomUUID(),
});
requireNoError(merchantTicketError, "Merchant opens a store-scoped support ticket");
const staffReplyKey = randomUUID();
const staffReplyInput = {
  p_ticket_id: customerTicketId,
  p_body: "Internal review note.",
  p_internal: true,
  p_status: "in_progress",
  p_priority: "high",
  p_assigned_to: null,
  p_attachment_path: null,
  p_idempotency_key: staffReplyKey,
};
const [staffReplyFirst, staffReplyRetry] = await Promise.all([
  staff.client.rpc("admin_support_reply", staffReplyInput),
  staff.client.rpc("admin_support_reply", staffReplyInput),
]);
requireNoError(staffReplyFirst.error, "Scoped support staff adds an internal note and updates ticket state");
requireNoError(staffReplyRetry.error, "Concurrent retry of the staff operation succeeds");
const staffMessages = await admin.from("support_messages").select("id").eq("ticket_id", customerTicketId).eq("author_id", staff.userId).eq("idempotency_key", staffReplyKey);
requireNoError(staffMessages.error, "Count idempotent staff messages");
assert(staffMessages.data?.length === 1, "Concurrent staff retries create one internal note");
const staffAudits = await admin.from("audit_logs").select("id").eq("entity_id", customerTicketId).eq("action", "support_ticket_updated");
requireNoError(staffAudits.error, "Count staff support audit events");
assert(staffAudits.data?.length === 1, "A retried staff operation creates one audit event");
const { data: internalAsCustomer, error: internalReadError } = await customer.client.from("support_messages")
  .select("id")
  .eq("ticket_id", customerTicketId)
  .eq("is_internal", true);
requireNoError(internalReadError, "Customer queries its support conversation");
assert(internalAsCustomer?.length === 0, "RLS hides internal staff notes from the customer");

const { data: customerLedger, error: customerLedgerError } = await customer.client.from("merchant_ledger_entries")
  .select("id").eq("vendor_id", vendorId);
requireNoError(customerLedgerError, "Customer queries ledger visibility");
assert(customerLedger?.length === 0, "RLS prevents customer access to merchant ledger rows");
const { data: merchantTickets, error: merchantTicketsError } = await merchant.client.from("support_tickets")
  .select("id").eq("id", customerTicketId);
requireNoError(merchantTicketsError, "Merchant queries support visibility");
assert(merchantTickets?.length === 0, "Merchant cannot read a customer's support ticket");
const { data: ownMerchantTicket, error: ownMerchantTicketError } = await merchant.client.from("support_tickets")
  .select("id").eq("id", merchantTicketId);
requireNoError(ownMerchantTicketError, "Merchant reads its own support ticket");
assert(ownMerchantTicket?.length === 1, "Merchant can read its own support ticket");

const { data: settlementId, error: createSettlementError } = await staff.client.rpc("create_merchant_settlement", {
  p_vendor_id: vendorId,
  p_amount: 300,
  p_method: "bank_transfer",
  p_notes: "E2E manual transfer record",
});
requireNoError(createSettlementError, "Scoped settlement staff reserves an available payout");
const { error: confirmSettlementError } = await staff.client.rpc("confirm_merchant_settlement", {
  p_settlement_id: settlementId,
  p_reference: `E2E-${randomUUID().slice(0, 10)}`,
  p_proof_path: null,
});
requireNoError(confirmSettlementError, "Scoped settlement staff records an external transfer reference");
const { data: summary, error: summaryError } = await merchant.client.rpc("get_merchant_finance_summary", { p_vendor_id: vendorId });
requireNoError(summaryError, "Merchant reads its RLS-scoped finance summary");
const finance = Array.isArray(summary) ? summary[0] : summary;
assert(Number(finance?.balance) === 510 && Number(finance?.paid_out) === 300, "Payout and ledger reconcile to the merchant balance");

console.log("Authenticated local finance/support E2E passed.");

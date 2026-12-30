import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { appOrigins } from "@/lib/app-origins";
import { encryptProviderSecret } from "@/lib/dropshipping/secret-vault";
import { calculateGlobalSellingPrice, type DecimalInput, type GlobalPriceRule } from "@/lib/dropshipping/pricing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const providers = z.enum(["aliexpress", "cj", "alibaba", "dsers", "1688", "temu"]);
const uuid = z.string().uuid();
const productInput = z.record(z.string(), z.unknown()).superRefine((value, context) => {
  if (Buffer.byteLength(JSON.stringify(value), "utf8") > 100_000) {
    context.addIssue({ code: "custom", message: "product_input_too_large" });
  }
});

const operationSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create_supplier"),
    provider_id: providers,
    display_name: z.string().trim().min(2).max(160),
    external_supplier_id: z.string().trim().max(200).optional(),
    source_country: z.string().trim().max(80).optional(),
    public_profile_url: z.string().trim().url().max(1200).optional(),
  }),
  z.object({ action: z.literal("set_supplier_status"), supplier_id: uuid, status: z.enum(["active", "paused", "blocked"]) }),
  z.object({ action: z.literal("create_product"), input: productInput }),
  z.object({ action: z.literal("set_product_status"), product_id: uuid, status: z.enum(["review", "published", "paused", "archived"]) }),
  z.object({ action: z.literal("review_purchase"), fulfillment_id: uuid, approve: z.boolean(), note: z.string().max(500).optional() }),
  z.object({
    action: z.literal("update_tracking"),
    fulfillment_id: uuid,
    status: z.enum(["purchased", "processing", "shipped", "in_transit", "delivered", "return_requested", "returned", "failed"]),
    tracking_number: z.string().trim().max(180).optional(),
    tracking_url: z.string().trim().max(1500).optional(),
    note: z.string().max(500).optional(),
  }),
  z.object({ action: z.literal("save_provider_credential"), provider_id: providers, secret: z.string().trim().min(1).max(8192) }),
  z.object({
    action: z.literal("save_price_rule"),
    scope: z.enum(["global", "provider", "supplier", "category", "product", "variant"]),
    provider_id: providers.optional(),
    target_id: uuid.optional(),
    method: z.enum(["percentage", "fixed", "minimum_profit", "manual"]),
    value: z.number().finite().nonnegative().max(1_000_000_000),
    allow_loss: z.boolean().optional(),
  }),
  z.object({ action: z.literal("retry_job"), job_id: uuid }),
  z.object({ action: z.literal("set_cod_deposit_percent"), percent: z.number().finite().min(0).max(100) }),
  z.object({
    action: z.literal("upsert_moq_rule"), scope: z.enum(["global", "provider", "supplier", "category", "product", "variant"]),
    provider_id: providers.optional(), target_id: uuid.nullable().optional(), minimum_quantity: z.number().int().min(0).max(1_000_000),
    minimum_order_value_egp: z.number().finite().min(0).max(1_000_000_000), is_active: z.boolean().optional(),
  }),
  z.object({ action: z.literal("create_shipping_quote"), input: productInput }),
  z.object({ action: z.literal("record_customs_status"), fulfillment_id: uuid, status: z.enum(["arrived", "in_clearance", "cleared", "held", "failed"]), reference: z.string().max(180).optional(), note: z.string().max(1000).optional(), occurred_at: z.string().datetime().optional() }),
  z.object({ action: z.literal("create_negotiation"), supplier_id: uuid, product_id: uuid.nullable().optional(), subject: z.string().trim().min(3).max(180), external_reference: z.string().max(180).optional() }),
  z.object({ action: z.literal("add_negotiation_message"), negotiation_id: uuid, sender_side: z.enum(["matjark", "supplier"]), body: z.string().trim().min(1).max(8000), attachment_path: z.string().max(300).optional(), external_message_id: z.string().max(180).optional() }),
  z.object({ action: z.literal("record_negotiation_offer"), negotiation_id: uuid, quantity: z.number().int().positive(), unit_price: z.number().finite().nonnegative(), currency: z.string().regex(/^[A-Za-z]{3}$/), fx_rate: z.number().finite().positive(), shipping_amount: z.number().finite().nonnegative(), offer_status: z.enum(["proposed", "accepted", "rejected", "withdrawn"]), terms: z.string().max(2000).optional() }),
  z.object({ action: z.literal("record_collection"), order_id: uuid, amount: z.number().finite().positive(), collection_method: z.enum(["cash", "vodafone_cash", "instapay", "card", "other"]), reference: z.string().max(180).optional(), note: z.string().max(1000).optional(), idempotency_key: z.string().min(8).max(160) }),
  z.object({ action: z.literal("record_settlement"), fulfillment_id: uuid, settlement_type: z.enum(["supplier", "carrier", "driver", "platform"]), amount: z.number().finite().positive(), currency: z.string().regex(/^[A-Za-z]{3}$/), fx_rate: z.number().finite().positive(), reference: z.string().trim().min(2).max(180), note: z.string().max(1000).optional(), idempotency_key: z.string().min(8).max(160) }),
]);

type LooseTable = {
  Row: Record<string, unknown>;
  Insert: Record<string, unknown>;
  Update: Record<string, unknown>;
  Relationships: [];
};
type ControlDatabase = {
  __InternalSupabase: { PostgrestVersion: "12" };
  public: {
    Tables: Record<string, LooseTable>;
    Views: Record<string, { Row: Record<string, unknown>; Relationships: [] }>;
    Functions: Record<string, { Args: Record<string, unknown>; Returns: unknown }>;
    Enums: Record<string, string>;
    CompositeTypes: Record<string, Record<string, unknown>>;
  };
};

const corsHeaders = (request: Request) => {
  const origin = request.headers.get("origin");
  if (origin && origin !== appOrigins.control) return null;
  const headers = new Headers({
    "Cache-Control": "private, no-store, max-age=0",
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "600",
  });
  if (origin) headers.set("Access-Control-Allow-Origin", origin);
  return headers;
};

function json(request: Request, value: unknown, status = 200) {
  const headers = corsHeaders(request) ?? new Headers();
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "private, no-store, max-age=0");
  headers.set("Vary", "Origin");
  return new Response(JSON.stringify(value), { status, headers });
}

function databaseErrorStatus(code: string | undefined) {
  if (code === "42501") return 403;
  if (code === "P0002") return 404;
  if (code === "23505") return 409;
  if (code?.startsWith("22") || code === "23514") return 422;
  return 500;
}

async function getAuthorizedClient(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const match = /^Bearer ([A-Za-z0-9._~-]{20,8192})$/.exec(authorization);
  if (!match) return { response: json(request, { error: "unauthorized" }, 401) } as const;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { response: json(request, { error: "service_unavailable" }, 503) } as const;

  const db = createSupabaseClient<ControlDatabase>(url, key, {
    global: { headers: { Authorization: `Bearer ${match[1]}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: { user }, error } = await db.auth.getUser(match[1]);
  if (error || !user) return { response: json(request, { error: "unauthorized" }, 401) } as const;
  return { db, user } as const;
}

type ControlDb = SupabaseClient<ControlDatabase>;

function inputRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function decimalField(value: unknown, fallback?: DecimalInput): DecimalInput {
  if (value === undefined || value === null || value === "") {
    if (fallback !== undefined) return fallback;
    throw new Error("price_input_missing");
  }
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value.trim())) return value.trim();
  throw new Error("price_input_invalid");
}

function calculatePrice(input: Record<string, unknown>, rule: GlobalPriceRule) {
  return calculateGlobalSellingPrice({
    supplierProductCost: decimalField(input.supplier_cost),
    internationalShipping: decimalField(input.international_shipping_cost, "0"),
    exchangeRateToEgp: decimalField(input.fx_rate),
    customsAndImportFeesEgp: decimalField(input.known_fees, "0"),
  }, rule);
}

async function priceProductInput(db: ControlDb, input: Record<string, unknown>) {
  const provider = providers.safeParse(input.provider_id);
  const supplierId = uuid.safeParse(input.supplier_id);
  const categoryId = input.category_id === undefined || input.category_id === null || input.category_id === ""
    ? null
    : uuid.safeParse(input.category_id);
  if (!provider.success || !supplierId.success || (categoryId && !categoryId.success)) {
    return { error: "invalid_pricing_scope", status: 422 } as const;
  }
  const { data, error } = await db.rpc("resolve_global_import_price_rule", {
    p_provider_id: provider.data,
    p_supplier_id: supplierId.data,
    p_category_id: categoryId ? categoryId.data : null,
  });
  if (error) return { error: "price_rule_lookup_failed", status: databaseErrorStatus(error.code) } as const;
  const ruleRows = Array.isArray(data) ? data as Record<string, unknown>[] : [];
  const storedRule = ruleRows[0];
  if (!storedRule || typeof storedRule.id !== "string" || typeof storedRule.scope !== "string"
    || typeof storedRule.method !== "string" || typeof storedRule.allow_loss !== "boolean") {
    return { error: "price_rule_missing", status: 422 } as const;
  }
  const method = storedRule.method;
  const value = decimalField(storedRule.value);
  const priceRule: GlobalPriceRule = {
    scope: storedRule.scope as GlobalPriceRule["scope"],
    providerCode: provider.data,
    percentage: method === "percentage" ? value : "0",
    fixedProfitEgp: method === "fixed" ? value : "0",
    minimumProfitEgp: method === "minimum_profit" ? value : "0",
    manualSellingPriceEgp: method === "manual" ? value : null,
    allowLoss: storedRule.allow_loss,
  };
  const lossNote = String(input.loss_approval_note ?? "").trim().slice(0, 500);
  if (priceRule.allowLoss && lossNote.length < 5) return { error: "loss_approval_note_required", status: 422 } as const;

  try {
    const basePrice = calculatePrice(input, priceRule);
    const rawVariants = input.variants === undefined ? [] : input.variants;
    if (!Array.isArray(rawVariants) || rawVariants.length > 100) return { error: "invalid_variants", status: 422 } as const;
    const variants = rawVariants.map((rawVariant) => {
      const variant = inputRecord(rawVariant);
      if (!variant) throw new Error("price_input_invalid");
      const source = inputRecord(variant.source_cost_snapshot) ?? {};
      const variantCosts = {
        supplier_cost: decimalField(source.supplier_cost, decimalField(input.supplier_cost)),
        international_shipping_cost: decimalField(source.shipping, decimalField(input.international_shipping_cost, "0")),
        fx_rate: decimalField(source.fx_rate, decimalField(input.fx_rate)),
        known_fees: decimalField(source.known_fees, decimalField(input.known_fees, "0")),
      };
      const price = calculatePrice(variantCosts, priceRule);
      return {
        ...variant,
        sale_price: price.sellingPriceEgp,
        source_cost_snapshot: {
          supplier_cost: variantCosts.supplier_cost,
          shipping: variantCosts.international_shipping_cost,
          fx_rate: variantCosts.fx_rate,
          landed_cost: price.landedCostEgp,
        },
      };
    });
    return {
      input: {
        ...input,
        provider_id: provider.data,
        supplier_id: supplierId.data,
        category_id: categoryId ? categoryId.data : null,
        sale_price: basePrice.sellingPriceEgp,
        margin_percent: method === "percentage" ? value : "0",
        allow_loss: priceRule.allowLoss,
        loss_approval_note: lossNote,
        variants,
        pricing_rule_snapshot: {
          id: storedRule.id,
          scope: priceRule.scope,
          method,
          value,
          landed_cost_egp: basePrice.landedCostEgp,
          sale_price_egp: basePrice.sellingPriceEgp,
          expected_profit_egp: basePrice.expectedProfitEgp,
          allow_loss: priceRule.allowLoss,
          loss_approval_note: priceRule.allowLoss ? lossNote : null,
        },
      },
    } as const;
  } catch (error) {
    const code = error instanceof Error ? error.message : "price_input_invalid";
    return { error: code === "price_rule_missing" ? code : "invalid_pricing_input", status: 422 } as const;
  }
}

async function permission(db: ControlDb, name: string) {
  const { data, error } = await db.rpc("has_staff_permission", { p_permission: name });
  return !error && data === true;
}

export async function OPTIONS(request: Request) {
  const headers = corsHeaders(request);
  return headers ? new Response(null, { status: 204, headers }) : new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  if (!corsHeaders(request)) return json(request, { error: "origin_not_allowed" }, 403);
  const auth = await getAuthorizedClient(request);
  if ("response" in auth) return auth.response;
  const { db } = auth;

  const [catalog, orders, payments, system] = await Promise.all([
    permission(db, "catalog.manage"),
    permission(db, "orders.manage"),
    permission(db, "payments.manage"),
    permission(db, "system.manage"),
  ]);
  if (!catalog && !orders && !payments && !system) return json(request, { error: "forbidden" }, 403);

  const snapshot: Record<string, unknown> = {
    permissions: { catalog, orders, payments, system },
    providers: [],
    suppliers: [],
    products: [],
    import_jobs: [],
    fulfillments: [],
    orders: [],
    order_items: [],
    shipment_events: [],
    financial_entries: [],
    financial_settlements: [],
    customer_collections: [],
    payment_allocations: [],
    moq_rules: [],
    shipping_quotes: [],
    negotiations: [],
    negotiation_messages: [],
    negotiation_offers: [],
    background_jobs: [],
  };
  const jobs: Promise<{ key: string; data: unknown; error: { code?: string } | null }>[] = [];
  const query = (key: string, operation: PromiseLike<{ data: unknown; error: { code?: string } | null }>) => {
    jobs.push(Promise.resolve(operation).then(({ data, error }) => ({ key, data: data ?? [], error })));
  };

  if (catalog || system) query("providers", db.from("global_dropship_providers").select("id,display_name,integration_status,capabilities,public_status_message,last_verified_at,last_error_code,updated_at").order("id"));
  if (catalog) {
    query("suppliers", db.from("global_dropship_suppliers").select("id,provider_id,external_supplier_id,display_name,public_profile_url,source_country,status,notes,created_at,updated_at").order("created_at", { ascending: false }).limit(200));
    query("products", db.from("products").select("id,slug,name,description,images,category_id,price,stock_quantity,is_available,global_eta_days_min,global_eta_days_max,created_at").eq("catalog_scope", "global").is("admin_deleted_at", null).order("created_at", { ascending: false }).limit(200));
    query("product_sources", db.from("global_product_sources").select("product_id,provider_id,supplier_id,external_product_id,source_url,source_status,supplier_currency,supplier_cost,international_shipping_cost,fx_rate,known_fees,landed_cost_snapshot,sale_price_snapshot,synced_stock,updated_at").order("updated_at", { ascending: false }).limit(200));
    query("import_jobs", db.from("global_import_jobs").select("id,provider_id,supplier_id,source_type,status,input_count,imported_count,duplicate_count,error_count,error_summary,created_at,completed_at").order("created_at", { ascending: false }).limit(100));
  }
  if (orders) query("fulfillments", db.from("global_fulfillments").select("id,order_id,supplier_id,provider_id,status,items_snapshot,product_cost_snapshot,shipping_cost_snapshot,currency_snapshot,fx_rate_snapshot,expected_delivery_from,expected_delivery_to,external_purchase_reference,tracking_number,tracking_url,customs_status,arrived_at_egypt,customs_reference,customs_note,customs_updated_at,created_at,updated_at").order("created_at", { ascending: false }).limit(200));
  if (catalog || system) query("background_jobs", db.from("global_background_jobs").select("id,job_type,provider_id,status,attempts,max_attempts,run_after,last_error_code,last_error_at,created_at,updated_at").order("created_at", { ascending: false }).limit(100));
  if (payments) query("financial_entries", db.from("global_financial_entries").select("id,fulfillment_id,order_id,entry_type,entry_state,amount,currency,base_amount,fx_rate,reference,notes,created_at").order("created_at", { ascending: false }).limit(200));
  if (payments) {
    query("financial_settlements", db.from("global_financial_settlements").select("id,fulfillment_id,settlement_type,amount,currency,fx_rate,base_amount_egp,reference,note,idempotency_key,settled_at").order("settled_at", { ascending: false }).limit(200));
    query("customer_collections", db.from("global_customer_collections").select("id,order_id,fulfillment_id,amount,currency,base_amount_egp,collection_method,reference,note,collected_at").order("collected_at", { ascending: false }).limit(200));
    const { data: financeSummary, error: financeError } = await db.rpc("get_global_financial_summary", { p_from: null, p_to: null });
    if (financeError) {
      console.error("Global dropshipping finance summary read failed", { code: financeError.code ?? null });
      return json(request, { error: "read_failed" }, 503);
    }
    snapshot.finance_summary = financeSummary;
  }
  if (orders) query("payment_allocations", db.from("global_order_payment_allocations").select("order_id,parent_order_id,payment_mode,product_amount_egp,tax_amount_egp,international_shipping_egp,deposit_percent_snapshot,amount_due_now_egp,amount_due_at_delivery_egp,deposit_payment_method,policy_version,policy_snapshot,created_at").order("created_at", { ascending: false }).limit(200));
  if (orders) query("shipping_groups", db.from("global_order_shipping_groups").select("parent_order_id,origin_country,supplier_shipping_egp,customer_shipping_fee_egp,charge_rate_percent,shipping_quote_id,created_at").order("created_at", { ascending: false }).limit(200));
  if (catalog) {
    query("moq_rules", db.from("global_moq_rules").select("id,scope,provider_id,supplier_id,category_id,product_id,variant_id,minimum_quantity,minimum_order_value_egp,is_active,created_at,updated_at").order("updated_at", { ascending: false }).limit(500));
    query("shipping_quotes", db.from("global_shipping_quotes").select("id,origin_country,destination_country,shipping_mode,carrier_name,route,quoted_amount,currency,fx_rate,consolidation_fee_egp,storage_handling_egp,customs_egp,final_delivery_egp,total_cost_egp,transit_days_min,transit_days_max,shipment_count,quote_source,source_reference,evidence_path,note,items_snapshot,status,quoted_at,expires_at").order("quoted_at", { ascending: false }).limit(300));
    query("negotiations", db.from("global_supplier_negotiations").select("id,supplier_id,product_id,external_reference,status,subject,created_by,created_at,updated_at").order("updated_at", { ascending: false }).limit(200));
    query("negotiation_messages", db.from("global_supplier_negotiation_messages").select("id,negotiation_id,sender_side,message_source,body,attachment_path,external_message_id,actor_id,created_at").order("created_at", { ascending: false }).limit(500));
    query("negotiation_offers", db.from("global_supplier_negotiation_offers").select("id,negotiation_id,offer_version,quantity,unit_price,currency,fx_rate,shipping_amount,offer_status,terms,actor_id,created_at").order("created_at", { ascending: false }).limit(500));
  }
  if (catalog || orders) {
    const { data: depositPercent, error: depositError } = await db.rpc("get_global_cod_deposit_percent");
    if (depositError) {
      console.error("Global dropshipping checkout policy read failed", { code: depositError.code ?? null });
      return json(request, { error: "read_failed" }, 503);
    }
    snapshot.cod_deposit_percent = depositPercent;
  }

  const results = await Promise.all(jobs);
  const failed = results.find((result) => result.error);
  if (failed) {
    console.error("Global dropshipping Control API read failed", { section: failed.key, code: failed.error?.code ?? null });
    return json(request, { error: "read_failed" }, 503);
  }
  for (const result of results) snapshot[result.key] = result.data;

  const fulfillmentRows = snapshot.fulfillments as { id: string; order_id: string }[];
  if (orders && fulfillmentRows.length) {
    const orderIds = [...new Set(fulfillmentRows.map((row) => row.order_id))];
    const [orderResult, itemResult, eventResult] = await Promise.all([
      db.from("orders").select("id,order_number,status,payment_method,payment_status,subtotal,tax_amount,delivery_fee,discount_amount,total_amount,created_at").in("id", orderIds),
      db.from("order_items").select("id,order_id,product_name,variant_name,quantity,unit_price,tax_amount,total_amount").in("order_id", orderIds),
      db.from("global_shipment_events").select("id,fulfillment_id,event_key,status,description,occurred_at,source").in("fulfillment_id", fulfillmentRows.map((row) => row.id)).order("occurred_at", { ascending: true }),
    ]);
    const nestedFailure = [orderResult, itemResult, eventResult].find((result) => result.error);
    if (nestedFailure?.error) {
      console.error("Global dropshipping Control API order read failed", { code: nestedFailure.error.code ?? null });
      return json(request, { error: "read_failed" }, 503);
    }
    snapshot.orders = orderResult.data ?? [];
    snapshot.order_items = itemResult.data ?? [];
    snapshot.shipment_events = eventResult.data ?? [];
  }

  if (catalog) {
    const suppliers = snapshot.suppliers as { id: string; display_name: string }[];
    const supplierNames = new Map(suppliers.map((supplier) => [supplier.id, supplier.display_name]));
    snapshot.product_sources = (snapshot.product_sources as Record<string, unknown>[] ?? []).map((source) => ({
      ...source,
      supplier_name: supplierNames.get(String(source.supplier_id)) ?? null,
    }));
  }
  return json(request, snapshot);
}

export async function POST(request: Request) {
  if (!corsHeaders(request)) return json(request, { error: "origin_not_allowed" }, 403);
  const auth = await getAuthorizedClient(request);
  if ("response" in auth) return auth.response;

  const contentLength = Number(request.headers.get("content-length") || "0");
  if (contentLength > 128_000) return json(request, { error: "request_too_large" }, 413);
  let raw: string;
  try { raw = await request.text(); } catch { return json(request, { error: "invalid_request" }, 400); }
  if (Buffer.byteLength(raw, "utf8") > 128_000) return json(request, { error: "request_too_large" }, 413);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return json(request, { error: "invalid_json" }, 400); }
  const parsed = operationSchema.safeParse(body);
  if (!parsed.success) return json(request, { error: "invalid_request", issues: parsed.error.issues.map((issue) => ({ path: issue.path, code: issue.code })) }, 422);

  const { db } = auth;
  const value = parsed.data;
  let result: { data: unknown; error: { code?: string } | null };
  switch (value.action) {
    case "create_supplier": {
      const profileUrl = value.public_profile_url ? new URL(value.public_profile_url) : null;
      if (profileUrl && (profileUrl.protocol !== "https:" || profileUrl.username || profileUrl.password)) return json(request, { error: "invalid_request" }, 422);
      result = await db.rpc("create_global_dropship_supplier", {
        p_provider_id: value.provider_id,
        p_display_name: value.display_name,
        p_external_supplier_id: value.external_supplier_id || null,
        p_source_country: value.source_country || null,
        p_public_profile_url: profileUrl?.toString() ?? null,
      });
      break;
    }
    case "set_supplier_status":
      result = await db.rpc("set_global_dropship_supplier_status", { p_supplier_id: value.supplier_id, p_status: value.status });
      break;
    case "create_product": {
      const priced = await priceProductInput(db, value.input);
      if ("error" in priced) return json(request, { error: priced.error }, priced.status);
      result = await db.rpc("create_global_catalog_product", { p_input: priced.input });
      break;
    }
    case "set_product_status":
      result = await db.rpc("set_global_product_status", { p_product_id: value.product_id, p_status: value.status });
      break;
    case "review_purchase":
      result = await db.rpc("review_global_purchase", { p_fulfillment_id: value.fulfillment_id, p_approve: value.approve, p_note: value.note || "" });
      break;
    case "update_tracking": {
      if (value.tracking_url) {
        try {
          const url = new URL(value.tracking_url);
          if (url.protocol !== "https:" || url.username || url.password) return json(request, { error: "invalid_request" }, 422);
        } catch { return json(request, { error: "invalid_request" }, 422); }
      }
      result = await db.rpc("update_global_fulfillment_tracking", {
        p_fulfillment_id: value.fulfillment_id,
        p_status: value.status,
        p_tracking_number: value.tracking_number || null,
        p_tracking_url: value.tracking_url || null,
        p_event_note: value.note || "",
      });
      break;
    }
    case "save_provider_credential": {
      let encrypted: Buffer;
      try { encrypted = encryptProviderSecret(value.secret) ?? Buffer.alloc(0); }
      catch { return json(request, { error: "credential_vault_unavailable" }, 503); }
      result = await db.rpc("save_global_provider_credential", { p_provider_id: value.provider_id, p_ciphertext: encrypted.toString("base64") });
      break;
    }
    case "save_price_rule":
      result = await db.rpc("upsert_global_price_rule", {
        p_scope: value.scope,
        p_provider_id: value.provider_id ?? null,
        p_target_id: value.target_id ?? null,
        p_method: value.method,
        p_value: value.value,
        p_allow_loss: value.allow_loss ?? false,
      });
      break;
    case "retry_job":
      result = await db.rpc("retry_global_dropshipping_job", { p_job_id: value.job_id });
      break;
    case "set_cod_deposit_percent":
      result = await db.rpc("set_global_cod_deposit_percent", { p_percent: value.percent });
      break;
    case "upsert_moq_rule":
      result = await db.rpc("upsert_global_moq_rule", {
        p_scope: value.scope,
        p_provider_id: value.provider_id ?? null,
        p_target_id: value.target_id ?? null,
        p_minimum_quantity: value.minimum_quantity,
        p_minimum_order_value_egp: value.minimum_order_value_egp,
        p_is_active: value.is_active ?? true,
      });
      break;
    case "create_shipping_quote":
      result = await db.rpc("create_manual_global_shipping_quote", { p_input: value.input });
      break;
    case "record_customs_status":
      result = await db.rpc("record_global_customs_status", {
        p_fulfillment_id: value.fulfillment_id,
        p_status: value.status,
        p_reference: value.reference ?? null,
        p_note: value.note ?? "",
        p_occurred_at: value.occurred_at ?? new Date().toISOString(),
      });
      break;
    case "create_negotiation":
      result = await db.rpc("create_global_supplier_negotiation", {
        p_supplier_id: value.supplier_id,
        p_product_id: value.product_id ?? null,
        p_subject: value.subject,
        p_external_reference: value.external_reference ?? null,
      });
      break;
    case "add_negotiation_message":
      result = await db.rpc("append_global_supplier_negotiation_message", {
        p_negotiation_id: value.negotiation_id,
        p_sender_side: value.sender_side,
        p_body: value.body,
        p_attachment_path: value.attachment_path ?? null,
        p_message_source: "manual",
        p_external_message_id: value.external_message_id ?? null,
      });
      break;
    case "record_negotiation_offer":
      result = await db.rpc("record_global_supplier_negotiation_offer", {
        p_negotiation_id: value.negotiation_id,
        p_quantity: value.quantity,
        p_unit_price: value.unit_price,
        p_currency: value.currency.toUpperCase(),
        p_fx_rate: value.fx_rate,
        p_shipping_amount: value.shipping_amount,
        p_offer_status: value.offer_status,
        p_terms: value.terms ?? "",
      });
      break;
    case "record_collection":
      result = await db.rpc("record_global_customer_collection", {
        p_order_id: value.order_id,
        p_amount: value.amount,
        p_collection_method: value.collection_method,
        p_reference: value.reference ?? null,
        p_note: value.note ?? "",
        p_idempotency_key: value.idempotency_key,
      });
      break;
    case "record_settlement":
      result = await db.rpc("record_global_financial_settlement", {
        p_fulfillment_id: value.fulfillment_id,
        p_settlement_type: value.settlement_type,
        p_amount: value.amount,
        p_currency: value.currency.toUpperCase(),
        p_fx_rate: value.fx_rate,
        p_reference: value.reference,
        p_note: value.note ?? "",
        p_idempotency_key: value.idempotency_key,
      });
      break;
  }

  if (result.error) {
    console.error("Global dropshipping Control API mutation failed", { action: value.action, code: result.error.code ?? null });
    return json(request, { error: "operation_failed", code: result.error.code ?? "UNKNOWN" }, databaseErrorStatus(result.error.code));
  }
  return json(request, { ok: true, result: result.data ?? null });
}

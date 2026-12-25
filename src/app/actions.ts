"use server";
import { refresh, revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isValidCoordinates } from "@/lib/maps/contracts";
import { requireAdminPermission, requireDriver, requireMerchant, requireSuperAdmin, requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { isInventoryMode } from "@/lib/inventory";
import { normalizeBannerTarget } from "@/lib/banner-target";
import { EDITABLE_ORDER_STATUSES } from "@/lib/order-workflow";
import { isValidStorePhone, normalizeStorePhone } from "@/lib/phone";
import { parseBannerDateTime, parseUpdatedBannerDateTime } from "@/lib/banner-datetime";
import { getDefaultProductPrice, parseProductPriceOptions, priceOptionsFitDiscount } from "@/lib/product-price-options";
import { getSupabaseFetchSnapshot, logServerPerformance, summarizeSupabaseFetches } from "@/lib/performance-diagnostics";
import { fileTypeFromBuffer } from "file-type";

function isProjectStorageUrl(value: string) { try { const configured = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL; return Boolean(configured && new URL(value).origin === new URL(configured).origin); } catch { return false; } }
function isCompatibleImageUrl(value: string) { try { const parsed = new URL(value); return parsed.protocol === "https:" && !parsed.username && !parsed.password || isProjectStorageUrl(value); } catch { return false; } }
function getBannerValidationError({ id, title, desktop, mobile, sort, duration, startsAt, endsAt }: { id?: string; title: string; desktop: string; mobile: string; sort: number; duration: number; startsAt: Date | null; endsAt: Date | null }) {
  if (id !== undefined && !/^[0-9a-f-]{36}$/i.test(id)) return "invalid_id";
  if (!title) return "title";
  if (!isProjectStorageUrl(desktop)) return "desktop_image";
  if (mobile && !isProjectStorageUrl(mobile)) return "mobile_image";
  if (!Number.isInteger(sort) || sort < 0) return "sort";
  if (!Number.isInteger(duration) || duration < 3 || duration > 30) return "duration";
  if ((startsAt && Number.isNaN(startsAt.getTime())) || (endsAt && Number.isNaN(endsAt.getTime()))) return "dates";
  if (startsAt && endsAt && endsAt <= startsAt) return "date_order";
  return null;
}
function normalizeCustomerPhone(value: string) { return value.trim().replace(/[()\s-]/g, ""); }
function isValidCustomerPhone(value: string) { return /^\+?\d{7,15}$/.test(value); }

export async function refreshCurrentPage(pathname: string) {
  if (pathname === "/store" || pathname === "/categories" || pathname.startsWith("/categories/")) {
    updateTag("storefront-categories");
  }
  refresh();
}

export async function updateCartItem(form: FormData) { const itemId = String(form.get("item_id") || ""); const qty = Math.trunc(Number(form.get("quantity"))); if (!itemId || !Number.isInteger(qty) || qty < 0 || qty > 99) redirect("/cart?error=quantity"); const db = await createClient(); const { data: { user } } = await db.auth.getUser(); if (!user) redirect("/login"); const { data: item, error: itemError } = await db.from("cart_items").select("id,cart:carts!inner(user_id)").eq("id", itemId).eq("cart.user_id", user.id).maybeSingle(); if (itemError || !item) redirect("/cart?error=quantity"); if (qty === 0) { const { error } = await db.from("cart_items").delete().eq("id", itemId); if (error) redirect("/cart?error=quantity"); } else { const { error } = await db.from("cart_items").update({ quantity: qty }).eq("id", itemId); if (error) redirect(`/cart?error=${error.code === "P0001" ? "stock" : "quantity"}`); } revalidatePath("/cart"); revalidatePath("/store"); if (qty === 0) redirect("/cart?removed=1"); }

export async function createParentOrder(form: FormData) {
  const addressId = String(form.get("address_id") || "");
  const notes = String(form.get("notes") || "").slice(0, 1000);
  const paymentMethod = String(form.get("payment_method") || "cash");
  const phone = normalizeCustomerPhone(String(form.get("customer_phone") || ""));
  const stagedReceiptPath = String(form.get("staged_receipt_path") || "");
  const idempotencyKey = String(form.get("checkout_idempotency_key") || "").trim().toLowerCase();
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login?next=/checkout");
  if (!addressId) return { status: "error" as const, error: "address" };
  if (!/^[0-9a-f]{32}$/.test(idempotencyKey)) return { status: "error" as const, error: "order" };
  if (!isValidCustomerPhone(phone)) return { status: "error" as const, error: "phone" };
  if (!["cash", "vodafone_cash", "instapay"].includes(paymentMethod)) return { status: "error" as const, error: "payment" };
  if (paymentMethod !== "cash") {
    const stagedPathPattern = new RegExp(`^staging/${user.id}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.receipt$`, "i");
    if (!stagedPathPattern.test(stagedReceiptPath)) return { status: "error" as const, error: "receipt" };
    const { data: stagedReceipt, error: stagedReceiptError } = await db.storage.from("payment-receipts").download(stagedReceiptPath);
    if (stagedReceiptError || !stagedReceipt || !["image/jpeg", "image/png", "image/webp"].includes(stagedReceipt.type) || stagedReceipt.size < 1 || stagedReceipt.size > 5 * 1024 * 1024) {
      return { status: "error" as const, error: "receipt" };
    }
  }
  const { data: address, error: addressPhoneError } = await db.from("addresses")
    .update({ phone }).eq("id", addressId).eq("user_id", user.id).select("id").maybeSingle();
  if (addressPhoneError) return { status: "error" as const, error: "phone" };
  if (!address) return { status: "error" as const, error: "address" };
  const { data: profile, error: profileError } = await db.from("profiles").update({ phone }).eq("id", user.id).select("id").maybeSingle();
  if (profileError || !profile) return { status: "error" as const, error: "phone" };
  const { data, error } = await db.rpc("create_parent_order_with_options", {
    p_address_id: addressId,
    p_notes: notes || null,
    p_payment_method: paymentMethod,
    p_idempotency_key: idempotencyKey,
  });
  if (error || !data?.length) {
    console.error("Checkout order creation failed", { code: error?.code, message: error?.message });
    if (error?.code === "22023" && /idempotency key was reused with different checkout details/i.test(error.message)) {
      return { status: "error" as const, error: "order-conflict" };
    }
    const message = (error?.message ?? "").toLocaleLowerCase();
    const orderError = message.includes("delivery zone minimum")
      ? "shipping_minimum"
      : message.includes("delivery order limit") || message.includes("delivery zone has reached its daily order limit")
        ? "delivery_limit"
        : "order";
    return { status: "error" as const, error: orderError };
  }

  const orderNumber = data[0].order_number as string;
  if (paymentMethod !== "cash") {
    const { data: childOrders, error: childOrdersError } = await db
      .from("orders")
      .select("id,payments:payments!payments_order_id_fkey(id,method,status)")
      .eq("parent_order_id", data[0].parent_order_id)
      .eq("customer_id", user.id);
    if (childOrdersError || !childOrders?.length) {
      console.error("Could not resolve checkout receipt orders", { code: childOrdersError?.code, message: childOrdersError?.message });
      revalidatePath("/cart");
      revalidatePath("/account/orders");
      revalidatePath("/account/profile");
      revalidatePath("/admin/orders");
      revalidatePath("/merchant/orders");
      return { status: "receipt_setup_error" as const, orderNumber, paymentMethod };
    }

    const paymentsByOrder = new Map(childOrders.flatMap((order) =>
      (order.payments ?? [])
        .filter((payment) => payment.method === paymentMethod && ["pending", "failed"].includes(payment.status))
        .map((payment) => [order.id, payment.id] as const),
    ));
    if (childOrders.some((order) => !paymentsByOrder.has(order.id))) {
      console.error("Could not resolve checkout receipt payments", { parentOrderId: data[0].parent_order_id });
      revalidatePath("/cart");
      revalidatePath("/account/orders");
      revalidatePath("/account/profile");
      revalidatePath("/admin/orders");
      revalidatePath("/merchant/orders");
      return { status: "receipt_setup_error" as const, orderNumber, paymentMethod };
    }

    revalidatePath("/cart");
    revalidatePath("/account/orders");
    revalidatePath("/account/profile");
    revalidatePath("/admin/orders");
    revalidatePath("/merchant/orders");
    return {
      status: "created" as const,
      orderNumber,
      paymentMethod,
      receiptTargets: childOrders.map((order) => ({ orderId: order.id, paymentId: paymentsByOrder.get(order.id)! })),
    };
  }

  revalidatePath("/cart");
  revalidatePath("/account/orders");
  revalidatePath("/account/profile");
  revalidatePath("/admin/orders");
  revalidatePath("/merchant/orders");
  return { status: "created" as const, orderNumber, paymentMethod, receiptTargets: [] };
}

export async function applyCouponToCart(form: FormData) {
  const actionName = "applyCouponToCart";
  const requestId = crypto.randomUUID();
  const actionStartedAt = performance.now();
  const stageDurations: Record<string, number> = {};
  let db: Awaited<ReturnType<typeof createClient>> | null = null;
  let outcome = "failed";
  let errorCategory: string | null = null;
  const timed = async <T,>(stage: string, operation: () => Promise<T> | PromiseLike<T>) => {
    const startedAt = performance.now();
    try {
      return await operation();
    } finally {
      stageDurations[stage] = Number((performance.now() - startedAt).toFixed(1));
    }
  };
  const vendorId = String(form.get("vendor_id") || "").trim();
  const code = String(form.get("coupon_code") || "").trim().toUpperCase().slice(0, 40);
  try {
    const auth = await timed("authenticationAndProfile", () => requireUser("/cart"));
    db = auth.db;

    if (!vendorId || !/^[A-Z0-9_-]{3,40}$/.test(code)) {
      outcome = "invalid-input";
      redirect("/cart?coupon=invalid");
    }

    const readStartedAt = performance.now();
    const [cartResult, couponResult] = await Promise.all([
      timed("cartLookupQuery", () => auth.db.from("carts").select("id").eq("vendor_id", vendorId).eq("user_id", auth.user.id).maybeSingle()),
      timed("couponQuery", () => auth.db.from("coupons")
        .select("id,vendor_id,is_active,starts_at,ends_at,usage_limit,used_count,per_customer_limit,min_order_amount,category_id,product_id")
        .eq("vendor_id", vendorId)
        .eq("code", code)
        .maybeSingle()),
    ]);
    stageDurations.independentReadWallMs = Number((performance.now() - readStartedAt).toFixed(1));
    const cart = cartResult.data;
    const coupon = couponResult.data;
    if (cartResult.error || couponResult.error || !cart) {
      errorCategory = cartResult.error || couponResult.error ? "database_query" : null;
      outcome = "coupon-or-cart-not-found";
      redirect("/cart?coupon=invalid");
    }
    const { data: cartItems, error: cartItemsError } = await timed("cartItemsAndProductsQuery", () => auth.db.from("cart_items")
      .select("quantity,product:products(id,category_id,vendor_id,price,discount_price)")
      .eq("cart_id", cart.id));
    if (cartItemsError || !cartItems?.length) {
      errorCategory = cartItemsError ? "database_query" : null;
      outcome = "cart-empty-or-unavailable";
      redirect("/cart?coupon=invalid");
    }

    const eligibilityStartedAt = performance.now();
    const now = Date.now();
    const couponEligible = Boolean(coupon && coupon.is_active && coupon.vendor_id === vendorId
      && new Date(coupon.starts_at).getTime() <= now
      && (!coupon.ends_at || new Date(coupon.ends_at).getTime() > now)
      && (coupon.usage_limit === null || coupon.used_count < coupon.usage_limit));
    if (!coupon || !couponEligible) {
      stageDurations.couponEligibilityMs = Number((performance.now() - eligibilityStartedAt).toFixed(1));
      outcome = "coupon-ineligible";
      redirect("/cart?coupon=invalid");
    }
    stageDurations.couponEligibilityMs = Number((performance.now() - eligibilityStartedAt).toFixed(1));

    const subtotalStartedAt = performance.now();
    const eligibleSubtotal = cartItems.reduce((sum, item) => {
      const product = Array.isArray(item.product) ? item.product[0] : item.product;
      if (!product || product.vendor_id !== vendorId || (coupon.category_id && product.category_id !== coupon.category_id) || (coupon.product_id && product.id !== coupon.product_id)) return sum;
      return sum + Number(item.quantity) * Number(product.discount_price && product.discount_price < product.price ? product.discount_price : product.price);
    }, 0);
    stageDurations.minimumOrderAndProductEligibilityMs = Number((performance.now() - subtotalStartedAt).toFixed(1));
    stageDurations.discountCalculationMs = 0;
    if (eligibleSubtotal <= 0 || eligibleSubtotal < Number(coupon.min_order_amount)) {
      outcome = "minimum-or-product-ineligible";
      redirect("/cart?coupon=invalid");
    }

    if (coupon.per_customer_limit !== null) {
      const usageStartedAt = performance.now();
      const { count, error } = await auth.db.from("coupon_usages")
        .select("id", { count: "exact", head: true })
        .eq("coupon_id", coupon.id)
        .eq("user_id", auth.user.id);
      stageDurations.usageLimitQueryMs = Number((performance.now() - usageStartedAt).toFixed(1));
      if (error || (count ?? 0) >= coupon.per_customer_limit) {
        if (error) errorCategory = "database_query";
        outcome = "customer-usage-limit";
        redirect("/cart?coupon=limit");
      }
    } else {
      stageDurations.usageLimitQueryMs = 0;
    }

    const updateStartedAt = performance.now();
    const { error: updateError } = await auth.db.from("carts").update({ coupon_id: coupon.id }).eq("id", cart.id).eq("user_id", auth.user.id);
    stageDurations.cartUpdateMs = Number((performance.now() - updateStartedAt).toFixed(1));
    if (updateError) {
      errorCategory = "database_query";
      outcome = "cart-update-failed";
      redirect("/cart?coupon=invalid");
    }
    const revalidationStartedAt = performance.now();
    revalidatePath("/cart"); revalidatePath("/checkout");
    stageDurations.revalidationMs = Number((performance.now() - revalidationStartedAt).toFixed(1));
    outcome = "applied";
    redirect("/cart?coupon=applied");
  } catch (error) {
    if (outcome === "failed") errorCategory = error instanceof Error ? error.name : "unknown";
    throw error;
  } finally {
    logServerPerformance("matjark_server_action", () => {
      const snapshot = db ? getSupabaseFetchSnapshot(db) : null;
      return {
      requestId,
      pathname: "/cart",
      actionName,
      outcome,
      errorCategory,
      stageDurations,
      ...(snapshot ? summarizeSupabaseFetches(snapshot) : {
        supabaseRequestCount: null,
        supabaseRequestMs: null,
        authRequestCount: null,
        databaseRequestCount: null,
        rpcRequestCount: null,
        storageRequestCount: null,
      }),
      supabaseRequests: snapshot?.requests ?? null,
      totalMs: Number((performance.now() - actionStartedAt).toFixed(1)),
      };
    });
  }
}

export async function removeCouponFromCart(form: FormData) {
  const { db, user } = await requireUser("/cart");
  const vendorId = String(form.get("vendor_id") || "").trim();
  if (!vendorId) redirect("/cart?coupon=invalid");
  const { error } = await db.from("carts").update({ coupon_id: null }).eq("vendor_id", vendorId).eq("user_id", user.id);
  if (error) redirect("/cart?coupon=invalid");
  revalidatePath("/cart"); revalidatePath("/checkout");
  redirect("/cart?coupon=removed");
}

export async function createAddress(form: FormData) {
  const returnTo = form.get("return_to") === "/account/profile" ? "/account/profile" : "/checkout";
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  const label = String(form.get("label") || "المنزل").trim().slice(0, 40);
  const line1 = String(form.get("line1") || "").trim().slice(0, 200);
  const line2 = String(form.get("line2") || "").trim().slice(0, 200);
  const city = String(form.get("city") || "").trim().slice(0, 100);
  const latitudeValue = String(form.get("latitude") || "").trim();
  const longitudeValue = String(form.get("longitude") || "").trim();
  const hasCoordinates = latitudeValue !== "" && longitudeValue !== "";
  const coordinates = hasCoordinates ? { latitude: Number(latitudeValue), longitude: Number(longitudeValue) } : null;
  const phone = normalizeCustomerPhone(String(form.get("phone") || ""));
  if (!line1 || !city || ((latitudeValue !== "" || longitudeValue !== "") && (!coordinates || !isValidCoordinates(coordinates)))) redirect(`${returnTo}?error=address`);
  if (!isValidCustomerPhone(phone)) redirect(`${returnTo}?error=phone`);
  const { count } = await db.from("addresses").select("id", { count: "exact", head: true }).eq("user_id", user.id);
  const { error } = await db.from("addresses").insert({ user_id: user.id, label, line1, line2: line2 || null, city, phone, country: "EG", latitude: coordinates?.latitude ?? null, longitude: coordinates?.longitude ?? null, is_default: (count ?? 0) === 0 });
  if (error) redirect(`${returnTo}?error=address`);
  revalidatePath(returnTo);
  revalidatePath("/account/profile");
  if (returnTo === "/account/profile") redirect("/account/profile?saved=1");
}

export async function updateProfile(form: FormData) { const db = await createClient(); const { data: { user } } = await db.auth.getUser(); if (!user) redirect("/login"); const fullName = String(form.get("full_name") || "").trim().slice(0, 100); const phone = String(form.get("phone") || "").trim().slice(0, 30); const { error } = await db.from("profiles").update({ full_name: fullName || null, phone: phone || null }).eq("id", user.id); if (error) redirect("/account/profile?error=save"); revalidatePath("/account/profile"); revalidatePath("/account"); redirect("/account/profile?saved=1"); }

function orderStatusRedirect(form: FormData, role: "admin" | "merchant", orderId: string, result: "updated" | "error" | "driver_required") {
  const base = `/${role}/orders`;
  const requested = String(form.get("return_to") || base);
  const isList = requested === base || requested.startsWith(`${base}?`);
  const isDetail = requested === `${base}/${orderId}`;
  const target = new URL(isList || isDetail ? requested : base, "https://matjark.local");
  target.searchParams.set(result, "1");
  return `${target.pathname}${target.search}`;
}

async function orderHasAssignedDriver(db: Awaited<ReturnType<typeof createClient>>, orderId: string) {
  const { data, error } = await db.from("orders").select("driver_id,store_driver_id").eq("id", orderId).maybeSingle();
  return !error && Boolean(data?.driver_id || data?.store_driver_id);
}

export async function updateMerchantOrderStatus(form: FormData) {
  const { db } = await requireMerchant();
  const id = String(form.get("order_id") || "");
  const status = String(form.get("status") || "");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !EDITABLE_ORDER_STATUSES.some((value) => value === status)) {
    redirect(orderStatusRedirect(form, "merchant", id, "error"));
  }
  if (status === "out_for_delivery" && !(await orderHasAssignedDriver(db, id))) {
    redirect(orderStatusRedirect(form, "merchant", id, "driver_required"));
  }
  const { error } = await db.rpc("transition_order_status", { p_order_id: id, p_status: status });
  if (error) redirect(orderStatusRedirect(form, "merchant", id, "error"));
  updateTag("storefront-best-selling");
  revalidatePath("/merchant/orders");
  revalidatePath("/merchant");
  revalidatePath("/account/orders");
  revalidatePath(`/orders/${id}`);
  revalidatePath("/admin/orders");
  redirect(orderStatusRedirect(form, "merchant", id, "updated"));
}

export async function reviewMerchantApplication(form: FormData) {
  const { db } = await requireSuperAdmin("/admin/merchant-requests");
  const id = String(form.get("application_id") || "").trim();
  const action = form.has("approve_application") ? "approve" : String(form.get("review_action") || "");
  const note = String(form.get("review_note") || "").trim().slice(0, 1000);
  if (!id) redirect("/admin/merchant-requests?error=review");
  if (["needs_changes", "rejected"].includes(action) && !note) redirect("/admin/merchant-requests?error=review");
  let error: { message: string } | null = null;
  if (action === "approve") ({ error } = await db.rpc("approve_merchant_application", { p_application_id: id }));
  else if (["under_review", "needs_changes", "rejected"].includes(action)) ({ error } = await db.rpc("review_merchant_application", { p_application_id: id, p_status: action, p_note: note || null }));
  else redirect("/admin/merchant-requests?error=review");
  if (error) redirect("/admin/merchant-requests?error=review");
  revalidatePath("/admin/merchant-requests");
  revalidatePath("/admin/stores");
  revalidatePath("/admin/merchants");
  revalidatePath("/become-merchant");
}

export async function createBanner(form: FormData) {
  const { db } = await requireAdminPermission("marketing.manage", "/admin");
  const title = String(form.get("title") || "").trim().slice(0, 160);
  const desktop = String(form.get("image_desktop") || "").trim();
  const mobile = String(form.get("image_mobile") || "").trim();
  const target = normalizeBannerTarget(String(form.get("target_url") || "").trim(), process.env.NEXT_PUBLIC_APP_URL || "https://matjark.store");
  const startsRaw = String(form.get("starts_at") || "").trim();
  const endsRaw = String(form.get("ends_at") || "").trim();
  const timezoneOffsetMinutes = Number(form.get("timezone_offset_minutes") || 0);
  const duration = Number(form.get("display_duration_seconds") || 6);
  const startsAt = parseBannerDateTime(startsRaw, timezoneOffsetMinutes);
  const endsAt = parseBannerDateTime(endsRaw, timezoneOffsetMinutes);
  const sort = Number(form.get("sort_order") || 0);
  if (target === undefined) redirect("/admin/banners?error=target");
  const validationError = getBannerValidationError({ title, desktop, mobile, sort, duration, startsAt, endsAt });
  if (validationError) redirect(`/admin/banners?error=${validationError}`);
  const { error } = await db.from("banners").insert({ title: { ar: title, en: title }, image_desktop: desktop, image_mobile: mobile || null, target_url: target, sort_order: sort, display_duration_seconds: duration, starts_at: startsAt?.toISOString() ?? null, ends_at: endsAt?.toISOString() ?? null, is_active: true });
  if (error) {
    console.error("Banner creation failed", { code: error.code, message: error.message });
    redirect("/admin/banners?error=save");
  }
  revalidatePath("/admin/banners"); revalidatePath("/store");
  redirect("/admin/banners?created=1");
}

export async function updateBanner(form: FormData) {
  const { db } = await requireAdminPermission("marketing.manage", "/admin");
  const id = String(form.get("banner_id") || "");
  const editQuery = /^[0-9a-f-]{36}$/i.test(id) ? `&edit=${encodeURIComponent(id)}` : "";
  const title = String(form.get("title") || "").trim().slice(0, 160);
  const desktop = String(form.get("image_desktop") || "").trim();
  const mobile = String(form.get("image_mobile") || "").trim();
  const target = normalizeBannerTarget(String(form.get("target_url") || "").trim(), process.env.NEXT_PUBLIC_APP_URL || "https://matjark.store");
  const startsRaw = String(form.get("starts_at") || "").trim();
  const endsRaw = String(form.get("ends_at") || "").trim();
  const timezoneOffsetMinutes = Number(form.get("timezone_offset_minutes") || 0);
  const originalStartsAt = String(form.get("original_starts_at") || "");
  const originalEndsAt = String(form.get("original_ends_at") || "");
  const startsAt = parseUpdatedBannerDateTime(startsRaw, originalStartsAt, timezoneOffsetMinutes);
  const endsAt = parseUpdatedBannerDateTime(endsRaw, originalEndsAt, timezoneOffsetMinutes);
  const duration = Number(form.get("display_duration_seconds"));
  const sort = Number(form.get("sort_order"));
  if (target === undefined) redirect(`/admin/banners?error=target${editQuery}`);
  const validationError = getBannerValidationError({ id, title, desktop, mobile, sort, duration, startsAt, endsAt });
  if (validationError) redirect(`/admin/banners?error=${validationError}${editQuery}`);
  const { data, error } = await db.from("banners").update({ title: { ar: title, en: title }, image_desktop: desktop, image_mobile: mobile || null, target_url: target || null, sort_order: sort, display_duration_seconds: duration, starts_at: startsAt?.toISOString() ?? null, ends_at: endsAt?.toISOString() ?? null }).eq("id", id).select("id").maybeSingle();
  if (error || !data) {
    console.error("Banner update failed", error ? { code: error.code, message: error.message } : { reason: "not_found", id });
    redirect(`/admin/banners?error=save${editQuery}`);
  }
  revalidatePath("/admin/banners"); revalidatePath("/store");
  redirect("/admin/banners?saved=1");
}

export async function reorderBanners(form: FormData) {
  const { db } = await requireAdminPermission("marketing.manage", "/admin");
  let ids: unknown;
  try { ids = JSON.parse(String(form.get("banner_ids") || "[]")); } catch { redirect("/admin/banners?error=order"); }
  if (!Array.isArray(ids) || ids.length > 100 || ids.some(id => typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) || new Set(ids).size !== ids.length) redirect("/admin/banners?error=order");
  const { error } = await db.rpc("reorder_banners", { p_banner_ids: ids });
  if (error) redirect("/admin/banners?error=order");
  revalidatePath("/admin/banners"); revalidatePath("/store");
  redirect("/admin/banners?ordered=1");
}

export async function saveStoreSettings(form: FormData): Promise<{ ok: boolean; error?: string }> {
  const { db, vendor } = await requireMerchant();
  const values: Record<string, unknown> = {};
  const read = (key: string, maxLength: number) => {
    if (!form.has(key)) return undefined;
    const value = String(form.get(key) ?? "").trim();
    if (value.length > maxLength) throw new Error("invalid");
    return value;
  };

  try {
    const businessName = read("business_name", 120);
    if (businessName !== undefined) {
      if (!businessName) return { ok: false, error: "invalid" };
      values.business_name = businessName;
    }

    const email = read("email", 160);
    if (email) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "invalid" };
      values.email = email.toLowerCase();
    }

    const phone = read("phone", 30);
    if (phone) {
      if (!/^[+0-9()\-\s]{6,30}$/.test(phone)) return { ok: false, error: "invalid" };
      values.phone = phone;
    }

    const address = read("store_address", 240);
    if (address) values.store_address = address;

    for (const [key, limit] of [["city", 100], ["region", 100], ["specialization", 120]] as const) {
      const value = read(key, limit);
      if (value !== undefined) values[key] = value || null;
    }

    const description = read("description", 2000);
    if (description !== undefined) values.description = { ar: description, en: description };

    if (form.has("is_open")) values.is_open = form.getAll("is_open").some((value) => value === "true" || value === "on");
    for (const key of ["logo_url", "banner_url"] as const) {
      const value = read(key, 2048);
      if (form.get(`clear_${key}`) === "true") {
        values[key] = null;
      } else if (value) {
        if (!isCompatibleImageUrl(value)) return { ok: false, error: "invalid" };
        values[key] = value;
      }
    }
  } catch {
    return { ok: false, error: "invalid" };
  }

  if (!Object.keys(values).length) return { ok: false, error: "empty" };

  const { data, error } = await db.from("vendors").update(values).eq("id", vendor.id).select("id").maybeSingle();
  if (error || !data) return { ok: false, error: "save" };
  revalidatePath("/merchant");
  revalidatePath("/merchant/profile");
  revalidatePath("/merchant/store-settings");
  revalidatePath("/merchant/store");
  revalidatePath("/merchant/settings");
  revalidatePath("/stores");
  if (vendor.slug) revalidatePath(`/stores/${vendor.slug}`);
  return { ok: true };
}

export async function saveMerchantInventoryMode(form: FormData) {
  const { db, vendor } = await requireMerchant();
  const mode = String(form.get("inventory_mode") || "");
  if (!isInventoryMode(mode)) redirect("/merchant/store-settings?error=inventory");
  const { error } = await db.rpc("set_store_inventory_mode", {
    p_vendor_id: vendor.id,
    p_inventory_mode: mode,
  });
  if (error) redirect("/merchant/store-settings?error=inventory");
  revalidatePath("/merchant");
  revalidatePath("/merchant/products");
  revalidatePath("/merchant/inventory");
  revalidatePath("/merchant/reports");
  revalidatePath("/store");
  revalidatePath("/products");
  revalidatePath("/stores");
  if (vendor.slug) revalidatePath(`/stores/${vendor.slug}`);
  redirect("/merchant/store-settings?inventory=updated");
}

export async function saveAdminInventoryMode(form: FormData) {
  const { db } = await requireAdminPermission("stores.manage", "/admin");
  const vendorId = String(form.get("vendor_id") || "");
  const mode = String(form.get("inventory_mode") || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(vendorId)
    || !isInventoryMode(mode)) redirect("/admin/stores?error=inventory");
  const { error } = await db.rpc("set_store_inventory_mode", {
    p_vendor_id: vendorId,
    p_inventory_mode: mode,
  });
  if (error) redirect(`/admin/stores/${vendorId}?error=inventory#settings`);
  revalidatePath("/admin");
  revalidatePath("/admin/stores");
  revalidatePath(`/admin/stores/${vendorId}`);
  revalidatePath("/admin/inventory");
  revalidatePath("/admin/products");
  revalidatePath("/admin/stores");
  revalidatePath("/admin/merchants");
  revalidatePath("/admin");
  revalidatePath("/merchant/products");
  revalidatePath("/products");
  revalidatePath("/store");
  redirect(`/admin/stores/${vendorId}?inventory=updated#settings`);
}

export async function setMerchantStoreOpen(form: FormData): Promise<{ ok: boolean; isOpen?: boolean }> {
  const { db, vendor } = await requireMerchant();
  if (vendor.status !== "approved") return { ok: false };
  const value = String(form.get("is_open") || "");
  if (value !== "true" && value !== "false") return { ok: false };
  const isOpen = value === "true";
  const { data, error } = await db.from("vendors")
    .update({ is_open: isOpen })
    .eq("id", vendor.id)
    .eq("status", "approved")
    .select("id")
    .maybeSingle();
  if (error || !data) return { ok: false };
  revalidatePath("/merchant");
  revalidatePath("/merchant/dashboard");
  revalidatePath("/merchant/store-settings");
  revalidatePath("/stores");
  revalidatePath("/products");
  revalidatePath("/categories");
  revalidatePath("/search");
  revalidatePath("/sitemap.xml");
  if (vendor.slug) revalidatePath(`/stores/${vendor.slug}`);
  return { ok: true, isOpen };
}

export async function hideMerchantProduct(form: FormData) { const { db, vendor } = await requireMerchant(); const id=String(form.get("product_id")||"");if(!id)return;const{error}=await db.from("products").update({is_available:false}).eq("id",id).eq("vendor_id",vendor.id);if(!error){updateTag("storefront-best-selling");revalidatePath("/merchant/products");revalidatePath("/products");redirect("/merchant/products");} }

export async function deleteMerchantProduct(form: FormData): Promise<void> {
  const { db, vendor } = await requireMerchant(); const id = String(form.get("product_id") || "").trim(); if (!id) redirect("/merchant/products?error=delete");
  const { data: product } = await db.from("products").select("id").eq("id", id).eq("vendor_id", vendor.id).maybeSingle(); if (!product) redirect("/merchant/products?error=delete");
  const { count, error: orderError } = await db.from("order_items").select("id", { count: "exact", head: true }).eq("product_id", id); if (orderError) redirect("/merchant/products?error=delete");
  if ((count ?? 0) > 0) { const { error } = await db.from("products").update({ is_available: false }).eq("id", id).eq("vendor_id", vendor.id); if (error) redirect("/merchant/products?error=delete"); updateTag("storefront-best-selling"); revalidatePath("/merchant/products"); revalidatePath("/products"); redirect("/merchant/products?archived=1"); }
  const { error } = await db.from("products").delete().eq("id", id).eq("vendor_id", vendor.id); if (error) redirect("/merchant/products?error=delete");
  updateTag("storefront-best-selling"); revalidatePath("/merchant/products"); revalidatePath("/products"); redirect("/merchant/products?deleted=1");
}

export async function setMerchantProductAvailability(form:FormData){const{db,vendor}=await requireMerchant();const id=String(form.get("product_id")||"");const available=String(form.get("is_available")||"")==="true";if(!id)return;const{error}=await db.from("products").update({is_available:available}).eq("id",id).eq("vendor_id",vendor.id);if(!error){updateTag("storefront-best-selling");revalidatePath("/merchant/products");revalidatePath("/products");revalidatePath(`/products/${id}`);redirect("/merchant/products");}}

export async function saveMerchantProduct(form: FormData): Promise<{ ok: boolean; reason?: string }> {
  const { db, vendor } = await requireMerchant();
  const id = String(form.get("product_id") || "").trim();
  const name = String(form.get("name") || "").trim().slice(0, 160);
  const description = String(form.get("description") || "").trim().slice(0, 4000);
  const categoryId = String(form.get("category_id") || "").trim();
  const internalCategoryId = String(form.get("vendor_product_category_id") || "").trim();
  const sku = String(form.get("sku") || "").trim().slice(0, 80);
  const barcode = String(form.get("barcode") || "").trim().slice(0, 80);
  const discount = String(form.get("discount_price") || "").trim();
  const discountPrice = discount ? Number(discount) : null;
  const stockText = String(form.get("stock_quantity") ?? "");
  const tracksStock = vendor.inventory_mode === "tracked";
  const stock = Number(stockText);
  let images: unknown; let specifications: unknown = {};
  let rawPriceOptions: unknown;
  try {
    images = JSON.parse(String(form.get("images_json") || "[]"));
    specifications = JSON.parse(String(form.get("specifications_json") || "{}"));
    rawPriceOptions = JSON.parse(String(form.get("price_options_json") || "[]"));
  } catch { return { ok: false, reason: "invalid" }; }
  const priceOptions = parseProductPriceOptions(rawPriceOptions);
  if (!priceOptions) return { ok: false, reason: "price-options" };
  const price = Number(getDefaultProductPrice(priceOptions) ?? form.get("price"));
  if (!name || !categoryId || (barcode && !/^[A-Za-z0-9._-]{3,80}$/.test(barcode)) || !Number.isFinite(price) || price <= 0 || (tracksStock && (!/^\d+$/.test(stockText) || !Number.isInteger(stock) || stock < 0)) || (discount && (!Number.isFinite(Number(discount)) || Number(discount) < 0 || Number(discount) >= price)) || !priceOptionsFitDiscount(priceOptions, price, discountPrice)) return { ok: false, reason: "invalid" };
  if (!Array.isArray(images) || images.length > 5 || images.some((url) => typeof url !== "string" || !isProjectStorageUrl(url))) return { ok: false, reason: "images" };
  if (!specifications || typeof specifications !== "object" || Array.isArray(specifications)) return { ok: false, reason: "invalid" };
  delete (specifications as Record<string, unknown>).price_options;
  const { data: assigned } = await db.from("vendor_categories").select("category_id").eq("vendor_id", vendor.id).eq("category_id", categoryId).maybeSingle();
  if (!assigned) return { ok: false, reason: "category" };
  if (internalCategoryId) {
    const { data: internalCategory } = await db.from("vendor_product_categories").select("id").eq("id", internalCategoryId).eq("vendor_id", vendor.id).eq("is_active", true).maybeSingle();
    if (!internalCategory) return { ok: false, reason: "internal-category" };
  }
  const { data: savedProductId, error } = await db.rpc("save_product_with_price_options", {
    p_product_id: id || null,
    p_vendor_id: vendor.id,
    p_category_id: categoryId,
    p_vendor_product_category_id: internalCategoryId || null,
    p_name: { ar: name, en: name },
    p_description: { ar: description, en: description },
    p_sku: sku || null,
    p_barcode: barcode || null,
    p_price: price,
    p_discount_price: discountPrice,
    p_stock_quantity: tracksStock ? stock : null,
    p_update_stock: tracksStock,
    p_images: images,
    p_specifications: specifications,
    p_is_available: String(form.get("is_available") || "") === "true",
    p_is_featured: null,
    p_slug: id ? null : `${name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 55)}-${crypto.randomUUID().slice(0, 8)}`,
    p_price_options: priceOptions,
  });
  if (error || !savedProductId) {
    console.error("Merchant product save RPC failed", { code: error?.code, message: error?.message });
    return { ok: false, reason: id ? "missing" : "save" };
  }
  updateTag("storefront-best-selling"); revalidatePath("/merchant/products"); revalidatePath("/products"); revalidatePath(`/stores/${vendor.id}`);
  return { ok: true };
}

export async function saveMerchantInternalCategory(form: FormData) {
  const { db, vendor } = await requireMerchant();
  const id = String(form.get("category_id") || "").trim();
  const name = String(form.get("name") || "").trim().slice(0, 100);
  const sort = Math.trunc(Number(form.get("sort_order") || 0));
  if (!name || !Number.isInteger(sort) || sort < 0 || sort > 10000) return;
  const payload = { name: { ar: name, en: name }, sort_order: sort, is_active: true };
  const result = id
    ? await db.from("vendor_product_categories").update(payload).eq("id", id).eq("vendor_id", vendor.id).select("id").maybeSingle()
    : await db.from("vendor_product_categories").insert({ ...payload, vendor_id: vendor.id }).select("id").maybeSingle();
  if (result.error || !result.data) return;
  revalidatePath("/merchant/categories"); revalidatePath("/merchant/products");
}

export async function setMerchantInternalCategoryStatus(form: FormData) {
  const { db, vendor } = await requireMerchant();
  const id = String(form.get("category_id") || "").trim();
  const active = String(form.get("is_active") || "") === "true";
  if (!id) return;
  const { error } = await db.from("vendor_product_categories").update({ is_active: active }).eq("id", id).eq("vendor_id", vendor.id);
  if (!error) { revalidatePath("/merchant/categories"); revalidatePath("/merchant/products"); }
}

export async function deleteMerchantInternalCategory(form: FormData) {
  const { db, vendor } = await requireMerchant();
  const id = String(form.get("category_id") || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/merchant/categories?error=delete");
  const { data: category, error: categoryError } = await db.from("vendor_product_categories").select("id").eq("id", id).eq("vendor_id", vendor.id).maybeSingle();
  if (categoryError || !category) redirect("/merchant/categories?error=delete");
  const { count, error: usageError } = await db.from("products").select("id", { count: "exact", head: true }).eq("vendor_id", vendor.id).eq("vendor_product_category_id", id);
  if (usageError) redirect("/merchant/categories?error=delete");
  const result = (count ?? 0) > 0
    ? await db.from("vendor_product_categories").update({ is_active: false }).eq("id", id).eq("vendor_id", vendor.id)
    : await db.from("vendor_product_categories").delete().eq("id", id).eq("vendor_id", vendor.id);
  if (result.error) redirect("/merchant/categories?error=delete");
  revalidatePath("/merchant/categories");
  revalidatePath("/merchant/products");
  redirect((count ?? 0) > 0 ? "/merchant/categories?archived=" + String(count) : "/merchant/categories?deleted=1");
}

export async function adjustMerchantInventory(form: FormData) {
  const { db, vendor } = await requireMerchant();
  const productId = String(form.get("product_id") || "").trim();
  const quantity = Math.trunc(Number(form.get("quantity")));
  const direction = String(form.get("direction") || "");
  const reason = String(form.get("reason") || "").trim().slice(0, 240);
  if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000000 || !["add", "remove"].includes(direction) || !reason) redirect("/merchant/inventory?error=invalid");
  const { data: owned } = await db.from("products").select("id").eq("id", productId).eq("vendor_id", vendor.id).maybeSingle();
  if (!owned) redirect("/merchant/inventory?error=product");
  const { error } = await db.rpc("adjust_product_inventory", { p_product_id: productId, p_delta: direction === "add" ? quantity : -quantity, p_reason: reason });
  if (error) redirect("/merchant/inventory?error=adjust");
  revalidatePath("/merchant/inventory"); revalidatePath("/merchant/products"); revalidatePath("/merchant");
  redirect("/merchant/inventory?adjusted=1");
}

export async function adjustAdminInventory(form: FormData) {
  const { db } = await requireAdminPermission("inventory.manage", "/admin");
  const productId = String(form.get("product_id") || "").trim();
  const quantity = Math.trunc(Number(form.get("quantity")));
  const direction = String(form.get("direction") || "");
  const reason = String(form.get("reason") || "").trim().slice(0, 240);
  if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000000 || !["add", "remove"].includes(direction) || !reason) redirect("/admin/inventory?error=invalid");
  const { error } = await db.rpc("adjust_product_inventory", { p_product_id: productId, p_delta: direction === "add" ? quantity : -quantity, p_reason: reason });
  if (error) redirect("/admin/inventory?error=adjust");
  revalidatePath("/admin/inventory"); revalidatePath("/admin/products"); revalidatePath("/merchant/inventory");
  redirect("/admin/inventory?adjusted=1");
}

export async function saveAdminProduct(form: FormData): Promise<{ ok: boolean; reason?: string }> {
  const actionId = crypto.randomUUID();
  const actionStartedAt = performance.now();
  const authzStartedAt = performance.now();
  const { db } = await requireAdminPermission("catalog.manage", "/admin");
  const authzMs = performance.now() - authzStartedAt;
  const id = String(form.get("product_id") || "").trim(); const vendorId = String(form.get("vendor_id") || "").trim();
  const categoryId = String(form.get("category_id") || "").trim(); const name = String(form.get("name") || "").trim().slice(0, 160);
  const description = String(form.get("description") || "").trim().slice(0, 4000); const sku = String(form.get("sku") || "").trim().slice(0, 80); const barcode = String(form.get("barcode") || "").trim().slice(0, 80);
  const discount = String(form.get("discount_price") || "").trim(); const discountPrice = discount ? Number(discount) : null; const stockText = String(form.get("stock_quantity") ?? ""); const stock = Number(stockText);
  let images: unknown; let specifications: unknown; let rawPriceOptions: unknown;
  try {
    images = JSON.parse(String(form.get("images_json") || "[]"));
    specifications = JSON.parse(String(form.get("specifications_json") || "{}"));
    rawPriceOptions = JSON.parse(String(form.get("price_options_json") || "[]"));
  } catch { return { ok: false, reason: "invalid" }; }
  const priceOptions = parseProductPriceOptions(rawPriceOptions);
  if (!priceOptions) return { ok: false, reason: "price-options" };
  const price = Number(getDefaultProductPrice(priceOptions) ?? form.get("price"));
  const internalCategoryId = String(form.get("vendor_product_category_id") || "").trim();
  if (!vendorId || !categoryId || !name || (barcode && !/^[A-Za-z0-9._-]{3,80}$/.test(barcode)) || !Number.isFinite(price) || price <= 0 || (discount && (!Number.isFinite(Number(discount)) || Number(discount) < 0 || Number(discount) >= price)) || !priceOptionsFitDiscount(priceOptions, price, discountPrice)) return { ok: false, reason: "invalid" };
  if (!Array.isArray(images) || images.length > 5 || images.some((url) => typeof url !== "string" || !isProjectStorageUrl(url)) || !specifications || typeof specifications !== "object" || Array.isArray(specifications)) return { ok: false, reason: "invalid" };
  delete (specifications as Record<string, unknown>).price_options;
  const relationshipStartedAt = performance.now();
  const { data: assignment, error: relationshipError } = await db.from("vendor_categories")
    .select("category_id,vendor:vendors!inner(id,status,inventory_mode)")
    .eq("vendor_id", vendorId)
    .eq("category_id", categoryId)
    .eq("vendor.status", "approved")
    .maybeSingle();
  const relationshipMs = performance.now() - relationshipStartedAt;
  const joinedVendor = Array.isArray(assignment?.vendor) ? assignment.vendor[0] : assignment?.vendor;
  if (relationshipError || !assignment || joinedVendor?.status !== "approved") {
    logServerPerformance("matjark_admin_product_save", {
      actionId,
      requestId: actionId,
      actionName: "saveAdminProduct",
      pathname: "/admin/products/[id]/edit",
      stageName: "store-category-authorization",
      outcome: "relationship-rejected",
      authzMs: Number(authzMs.toFixed(1)),
      relationshipMs: Number(relationshipMs.toFixed(1)),
      ...summarizeSupabaseFetches(getSupabaseFetchSnapshot(db)),
      supabaseRequests: getSupabaseFetchSnapshot(db).requests,
      totalMs: Number((performance.now() - actionStartedAt).toFixed(1)),
      errorCode: relationshipError?.code ?? null,
    });
    return { ok: false, reason: "relationship" };
  }
  const vendor = joinedVendor;
  const tracksStock = vendor.inventory_mode === "tracked";
  if (tracksStock && (!/^\d+$/.test(stockText) || !Number.isInteger(stock) || stock < 0)) return { ok: false, reason: "invalid" };
  const saveStartedAt = performance.now();
  const { data: savedProductId, error } = await db.rpc("save_product_with_price_options", {
    p_product_id: id || null,
    p_vendor_id: vendorId,
    p_category_id: categoryId,
    p_vendor_product_category_id: internalCategoryId || null,
    p_name: { ar: name, en: name },
    p_description: { ar: description, en: description },
    p_sku: sku || null,
    p_barcode: barcode || null,
    p_price: price,
    p_discount_price: discountPrice,
    p_stock_quantity: tracksStock ? stock : null,
    p_update_stock: tracksStock,
    p_images: images,
    p_specifications: specifications,
    p_is_available: String(form.get("is_available") || "") === "true",
    p_is_featured: String(form.get("is_featured") || "") === "true",
    p_slug: id ? null : `${name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 55)}-${crypto.randomUUID().slice(0, 8)}`,
    p_price_options: priceOptions,
  });
  const saveRpcMs = performance.now() - saveStartedAt;
  if (error || !savedProductId) {
    console.error("Admin product save RPC failed", { code: error?.code, message: error?.message });
    logServerPerformance("matjark_admin_product_save", {
      actionId,
      requestId: actionId,
      actionName: "saveAdminProduct",
      pathname: "/admin/products/[id]/edit",
      stageName: "save-rpc",
      outcome: "save-failed",
      authzMs: Number(authzMs.toFixed(1)),
      relationshipMs: Number(relationshipMs.toFixed(1)),
      saveRpcMs: Number(saveRpcMs.toFixed(1)),
      ...summarizeSupabaseFetches(getSupabaseFetchSnapshot(db)),
      supabaseRequests: getSupabaseFetchSnapshot(db).requests,
      totalMs: Number((performance.now() - actionStartedAt).toFixed(1)),
      errorCode: error?.code ?? null,
    });
    return { ok: false, reason: id ? "missing" : "save" };
  }
  const revalidationStartedAt = performance.now();
  updateTag("storefront-best-selling"); revalidatePath("/admin/products"); revalidatePath("/products"); revalidatePath(`/stores/${vendorId}`);
  logServerPerformance("matjark_admin_product_save", {
    actionId,
    requestId: actionId,
    actionName: "saveAdminProduct",
    pathname: "/admin/products/[id]/edit",
    stageName: "revalidation-and-response",
    outcome: "saved",
    authzMs: Number(authzMs.toFixed(1)),
    relationshipMs: Number(relationshipMs.toFixed(1)),
    saveRpcMs: Number(saveRpcMs.toFixed(1)),
    revalidationMs: Number((performance.now() - revalidationStartedAt).toFixed(1)),
    ...summarizeSupabaseFetches(getSupabaseFetchSnapshot(db)),
    supabaseRequests: getSupabaseFetchSnapshot(db).requests,
    totalMs: Number((performance.now() - actionStartedAt).toFixed(1)),
  });
  return { ok: true };
}

export async function duplicateAdminProduct(form: FormData) {
  const { db, user } = await requireAdminPermission("catalog.manage", "/admin");
  const productId = String(form.get("product_id") || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(productId)) redirect("/admin/products?error=duplicate");
  const { data: source } = await db.from("products").select("vendor_id,category_id,vendor_product_category_id,name,description,images,specifications,price,discount_price,tax_rate,preparation_minutes").eq("id", productId).maybeSingle();
  if (!source) redirect("/admin/products?error=duplicate");
  const name = source.name && typeof source.name === "object" && !Array.isArray(source.name)
    ? { ...(source.name as Record<string, unknown>), ar: `${String((source.name as Record<string, unknown>).ar || "منتج")} (نسخة)` }
    : { ar: `${String(source.name || "منتج")} (نسخة)`, en: `${String(source.name || "Product")} (copy)` };
  const slugBase = String((source.name as Record<string, unknown> | null)?.ar || "product").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 45) || "product";
  const { data: copy, error } = await db.from("products").insert({
    vendor_id: source.vendor_id,
    category_id: source.category_id,
    vendor_product_category_id: source.vendor_product_category_id,
    name,
    description: source.description,
    images: source.images,
    specifications: source.specifications,
    price: source.price,
    discount_price: source.discount_price,
    tax_rate: source.tax_rate,
    preparation_minutes: source.preparation_minutes,
    slug: `${slugBase}-${crypto.randomUUID().slice(0, 8)}`,
    sku: null,
    barcode: null,
    stock_quantity: 0,
    is_available: false,
  }).select("id").single();
  if (error || !copy) redirect("/admin/products?error=duplicate");
  await db.from("audit_logs").insert({ actor_id: user.id, action: "product_duplicated", entity_type: "product", entity_id: copy.id, metadata: { source_product_id: productId, vendor_id: source.vendor_id } });
  revalidatePath("/admin/products");
  revalidatePath("/merchant/products");
  redirect(`/admin/products/${copy.id}`);
}

export async function updateBannerStatus(form: FormData) {
  const { db } = await requireAdminPermission("marketing.manage", "/admin");
  const id = String(form.get("banner_id") || "");
  const action = String(form.get("banner_action") || "");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !["delete", "activate", "pause"].includes(action)) redirect("/admin/banners?error=action");
  const result = action === "delete"
    ? await db.from("banners").delete().eq("id", id).select("id").maybeSingle()
    : await db.from("banners").update({ is_active: action === "activate" }).eq("id", id).select("id").maybeSingle();
  if (result.error || !result.data) redirect("/admin/banners?error=save");
  revalidatePath("/admin/banners");
  revalidatePath("/store");
  redirect(action === "delete" ? "/admin/banners?deleted=1" : "/admin/banners?saved=1");
}

export async function saveCategory(form: FormData): Promise<boolean> { const { db }=await requireAdminPermission("catalog.manage", "/admin");const name=String(form.get("name")||"").trim().slice(0,100);const description=String(form.get("description")||"").trim().slice(0,1000);const image=String(form.get("image_url")||"").trim();const sort=Math.trunc(Number(form.get("sort_order")||0));const inventoryMode=String(form.get("default_inventory_mode")||"");if(!name|| !Number.isInteger(sort) || (image&&!isProjectStorageUrl(image)) || (inventoryMode&&!isInventoryMode(inventoryMode)))return false;const slug=name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,"-").replace(/^-|-$/g,"").slice(0,80);const{error}=await db.from("categories").insert({name:{ar:name,en:name},description:{ar:description,en:description},slug,image_url:image||null,sort_order:sort,is_active:true,default_inventory_mode:inventoryMode||null});if(error)return false;updateTag("storefront-categories");revalidatePath("/admin/categories");revalidatePath("/categories");return true; }

export async function setEmployeeAdminRole(form: FormData) {
  const { db, user } = await requireSuperAdmin();
  const id = String(form.get("profile_id") || "").trim();
  const action = String(form.get("employee_action") || "");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !["grant", "revoke"].includes(action)) return;
  const role = action === "grant" ? "admin" : "customer";
  if (action === "revoke") {
    const { error } = await db.rpc("set_staff_permissions", { p_profile_id: id, p_full_access: false, p_permission_keys: [] });
    if (error) redirect("/admin/employees?error=save");
  }
  const { error } = await db.from("profiles").update({ role, ...(action === "grant" ? { staff_permissions_enforced: true } : {}) }).eq("id", id).neq("role", "super_admin");
  if (error) redirect("/admin/employees?error=save");
  if (action === "grant") {
    const { error: permissionsError } = await db.rpc("set_staff_permissions", { p_profile_id: id, p_full_access: false, p_permission_keys: [] });
    if (permissionsError) redirect("/admin/employees?error=save");
  }
  await db.from("audit_logs").insert({ actor_id: user.id, action: action === "grant" ? "admin_access_granted" : "admin_access_revoked", entity_type: "profile", entity_id: id, metadata: { role } });
  revalidatePath("/admin/employees");
  revalidatePath("/admin/roles");
}

export async function inviteMarketplaceUser(form: FormData) {
  const { db, user } = await requireSuperAdmin();
  const name = String(form.get("full_name") || "").trim().slice(0, 100);
  const email = String(form.get("email") || "").trim().toLowerCase().slice(0, 254);
  const role = String(form.get("account_role") || "");
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !["vendor", "admin"].includes(role)) redirect("/admin/employees?error=invalid");
  const admin = createAdminClient();
  if (!admin) redirect("/admin/employees?error=setup");
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://matjark.store";
  const destination = role === "vendor" ? "/become-merchant" : "/admin";
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name: name },
    redirectTo: `${baseUrl}/auth/callback?next=${encodeURIComponent(destination)}`,
  });
  if (error || !data.user) redirect(`/admin/employees?error=${error?.code === "email_exists" ? "exists" : "invite"}`);
  const { error: profileError } = await admin.from("profiles").update({ full_name: name, role, is_active: true, ...(role === "admin" ? { staff_permissions_enforced: true } : {}) }).eq("id", data.user.id);
  if (profileError) {
    await admin.auth.admin.deleteUser(data.user.id);
    redirect("/admin/employees?error=profile");
  }
  await db.from("audit_logs").insert({ actor_id: user.id, action: role === "vendor" ? "merchant_account_invited" : "staff_account_invited", entity_type: "profile", entity_id: data.user.id, metadata: { email, role } });
  revalidatePath("/admin/employees");
  redirect("/admin/employees?invited=1");
}

export async function setEmployeeActive(form: FormData) {
  const { db, user } = await requireSuperAdmin();
  const id = String(form.get("profile_id") || "").trim();
  const active = String(form.get("is_active") || "") === "true";
  if (!id || id === user.id) redirect("/admin/employees?error=invalid");
  const admin = createAdminClient();
  if (!admin) redirect("/admin/employees?error=setup");
  const { data: profile } = await admin.from("profiles").select("id,role,is_active").eq("id", id).in("role", ["admin", "vendor"]).maybeSingle();
  if (!profile) redirect("/admin/employees?error=invalid");
  const { error: profileError } = await admin.from("profiles").update({ is_active: active }).eq("id", id);
  if (profileError) redirect("/admin/employees?error=save");
  const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: active ? "none" : "876000h" });
  if (error) {
    await admin.from("profiles").update({ is_active: profile.is_active }).eq("id", id);
    redirect("/admin/employees?error=save");
  }
  await db.from("audit_logs").insert({ actor_id: user.id, action: active ? "staff_account_activated" : "staff_account_deactivated", entity_type: "profile", entity_id: id, metadata: { role: profile.role } });
  revalidatePath("/admin/employees");
}

export async function saveStaffPermissions(form: FormData) {
  const { db } = await requireSuperAdmin();
  const profileId = String(form.get("profile_id") || "").trim();
  const fullAccess = String(form.get("access_mode") || "scoped") === "full";
  if (!/^[0-9a-f-]{36}$/i.test(profileId)) redirect("/admin/roles?error=invalid");
  const permissions = fullAccess ? [] : ["catalog.manage", "orders.manage", "customers.manage", "inventory.manage", "marketing.manage", "shipping.manage", "reports.view", "payments.manage", "stores.manage", "support.manage", "commissions.manage", "settlements.manage", "system.manage", "used_listings.manage", "drivers.manage"].filter((permission) => form.get(permission) === "on");
  const { error } = await db.rpc("set_staff_permissions", { p_profile_id: profileId, p_full_access: fullAccess, p_permission_keys: permissions });
  if (error) redirect("/admin/roles?error=save");
  revalidatePath("/admin/roles");
  revalidatePath("/admin");
}

export async function saveAppSetting(form: FormData) {
  const { db, user } = await requireSuperAdmin();
  const key = String(form.get("key") || "").trim();
  const raw = String(form.get("value") ?? "").trim();
  const tab = String(form.get("tab") || "general");
  if (!key || key.length > 100 || /secret|token|password|private|api[_-]?key/i.test(key)) return;
  if (!["general", "store", "orders", "payments", "shipping", "commissions", "notifications", "seo", "contact"].includes(tab)) return;
  const kind = String(form.get("kind") || "");
  let value: unknown;
  if (kind === "string") value = raw;
  else { try { value = JSON.parse(raw); } catch { return; } }
  if (typeof value === "string" && value.length > 500) return;
  if (typeof value === "number" && (!Number.isFinite(value) || Math.abs(value) > 1_000_000_000)) return;
  if (typeof value === "number" && /(?:\.fee|\.minimum|\.amount|\.rate|\.days|\.orders|\.sort_order)$/.test(key) && value < 0) redirect(`/admin/settings?tab=${tab}&error=save`);
  if (typeof value === "number" && key === "commissions.platform_rate" && value > 100) redirect(`/admin/settings?tab=${tab}&error=save`);
  if (key === "shipping.delivery_fee_mode" && (typeof value !== "string" || !["single_per_order", "per_store"].includes(value))) redirect(`/admin/settings?tab=${tab}&error=save`);
  if (key === "delivery.merchant_driver_management_enabled" && typeof value !== "boolean") redirect(`/admin/settings?tab=shipping&error=save`);
  if (key === "delivery.platform_offer_timeout_seconds" && (typeof value !== "number" || !Number.isInteger(value) || value < 15 || value > 180)) redirect(`/admin/settings?tab=shipping&error=save`);
  if (key === "shipping.paid_by" && (typeof value !== "string" || !["customer", "platform", "merchant"].includes(value))) redirect(`/admin/settings?tab=${tab}&error=save`);
  if (["shipping.eta_days_min", "shipping.eta_days_max", "shipping.max_orders_per_day"].includes(key)
    && (typeof value !== "number" || !Number.isInteger(value) || value < 0)) redirect(`/admin/settings?tab=${tab}&error=save`);
  if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") return;
  const { data: existing, error: readError } = await db.from("app_settings").select("key").eq("key", key).maybeSingle();
  if (readError || !existing) redirect(`/admin/settings?tab=${tab}&error=save`);
  if (key === "shipping.eta_days_min" || key === "shipping.eta_days_max") {
    const siblingKey = key === "shipping.eta_days_min" ? "shipping.eta_days_max" : "shipping.eta_days_min";
    const { data: sibling, error: siblingError } = await db.from("app_settings").select("value").eq("key", siblingKey).maybeSingle();
    if (siblingError || !sibling) redirect(`/admin/settings?tab=${tab}&error=save`);
    const minimum = key === "shipping.eta_days_min" ? Number(value) : Number(sibling.value);
    const maximum = key === "shipping.eta_days_max" ? Number(value) : Number(sibling.value);
    if (!Number.isInteger(minimum) || !Number.isInteger(maximum) || maximum < minimum) redirect(`/admin/settings?tab=${tab}&error=save`);
  }
  const { error } = await db.from("app_settings").update({ value, updated_by: user.id, updated_at: new Date().toISOString() }).eq("key", key);
  if (!error) {
    await db.from("audit_logs").insert({ actor_id: user.id, action: "app_setting_updated", entity_type: "app_setting", metadata: { key } });
    if (key.startsWith("seo.") || key.startsWith("general.") || key.startsWith("contact.")) {
      updateTag("public-platform-settings");
      revalidatePath("/", "layout");
    }
    if (key === "seo.indexing") {
      revalidatePath("/robots.txt");
      revalidatePath("/sitemap.xml");
    }
    revalidatePath("/admin/settings");
    revalidatePath("/checkout");
    redirect(`/admin/settings?tab=${tab}&saved=1`);
  }
  redirect(`/admin/settings?tab=${tab}&error=save`);
}

export async function createSupportTicket(form: FormData) {
  const { db, user } = await requireUser("/account/support");
  const { data: profile } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
  const vendorRole = profile?.role === "vendor";
  const vendor = vendorRole ? await requireMerchant("/account/support") : null;
  const subject = String(form.get("subject") || "").trim().slice(0, 160);
  const body = String(form.get("message") || "").trim().slice(0, 5000);
  const category = String(form.get("category") || "other");
  const orderId = String(form.get("order_id") || "").trim() || null;
  const idempotencyKey = String(form.get("idempotency_key") || "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idempotencyKey)) redirect("/account/support?error=invalid");
  if (subject.length < 3 || !body || !["orders","products","account","payments","settlements","shipping","other"].includes(category)) redirect("/account/support?error=invalid");
  const { error } = await db.rpc("create_support_ticket",{p_requester_role:vendorRole?"vendor":"customer",p_vendor_id:vendor?.vendor.id||null,p_order_id:orderId,p_subject:subject,p_category:category,p_body:body,p_idempotency_key:idempotencyKey});
  if (error) redirect("/account/support?error=save");
  revalidatePath("/account/support"); revalidatePath("/admin/support");
  redirect("/account/support?created=1");
}

export async function replySupportTicket(form: FormData) {
  const { db } = await requireUser("/account/support");
  const ticketId=String(form.get("ticket_id")||""); const body=String(form.get("message")||"").trim().slice(0,5000);
  const idempotencyKey=String(form.get("idempotency_key")||"").trim();
  if(!ticketId||!body||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idempotencyKey)) redirect("/account/support?error=invalid");
  const { error }=await db.rpc("reply_support_ticket",{p_ticket_id:ticketId,p_body:body,p_idempotency_key:idempotencyKey});
  if(error) redirect("/account/support?error=save");
  revalidatePath("/account/support"); revalidatePath("/admin/support"); redirect("/account/support?replied=1");
}

export async function adminSupportReply(form: FormData) {
  const { db }=await requireAdminPermission("support.manage","/admin/support");
  const id=String(form.get("ticket_id")||""); const body=String(form.get("message")||"").trim().slice(0,5000);
  const idempotencyKey=String(form.get("idempotency_key")||"").trim();
  const status=String(form.get("status")||""); const priority=String(form.get("priority")||""); const internal=form.get("internal_note")==="on";
  const assignee=String(form.get("assigned_to")||"")||null;
  if(!id||!body||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idempotencyKey)||!(["new","open","in_progress","waiting_customer","resolved","closed"].includes(status))||!(["low","normal","high","urgent"].includes(priority))) redirect("/admin/support?error=invalid");
  const { error }=await db.rpc("admin_support_reply",{p_ticket_id:id,p_body:body,p_internal:internal,p_status:status,p_priority:priority,p_assigned_to:assignee,p_attachment_path:null,p_idempotency_key:idempotencyKey});
  if(error) redirect("/admin/support?error=reply");
  revalidatePath("/admin/support"); revalidatePath("/account/support"); redirect("/admin/support?saved=1");
}

export async function createMerchantSettlement(form: FormData) {
  const { db }=await requireAdminPermission("settlements.manage","/admin/settlements");
  const vendor=String(form.get("vendor_id")||""); const amount=Number(form.get("amount")); const method=String(form.get("method")||""); const notes=String(form.get("notes")||"").trim().slice(0,500);
  const idempotencyKey=String(form.get("idempotency_key")||"");
  if(!/^[0-9a-f-]{36}$/i.test(vendor)||!Number.isFinite(amount)||amount<=0||!/^[0-9a-f-]{36}$/i.test(idempotencyKey)) redirect("/admin/settlements?error=invalid");
  const {error}=await db.rpc("create_merchant_settlement",{p_vendor_id:vendor,p_amount:amount,p_method:method,p_notes:notes||null,p_idempotency_key:idempotencyKey});
  if(error) redirect("/admin/settlements?error=save");
  revalidatePath("/admin/settlements"); revalidatePath("/merchant/finances"); redirect("/admin/settlements?saved=1");
}

export async function confirmMerchantSettlement(form: FormData) {
  const { db }=await requireAdminPermission("settlements.manage","/admin/settlements");
  const id=String(form.get("settlement_id")||""); const reference=String(form.get("transfer_reference")||"").trim().slice(0,160);
  if(!id||reference.length<3) redirect("/admin/settlements?error=invalid");
  const {error}=await db.rpc("confirm_merchant_settlement",{p_settlement_id:id,p_reference:reference,p_proof_path:null});
  if(error) redirect("/admin/settlements?error=confirm");
  revalidatePath("/admin/settlements"); revalidatePath("/merchant/finances"); revalidatePath("/merchant/transactions"); redirect("/admin/settlements?confirmed=1");
}

export async function rejectMerchantSettlement(form: FormData) {
  const {db}=await requireAdminPermission("settlements.manage","/admin/settlements");
  const id=String(form.get("settlement_id")||"");const reason=String(form.get("reason")||"").trim().slice(0,500);
  if(!id||reason.length<5)redirect("/admin/settlements?error=invalid");
  const {error}=await db.rpc("reject_merchant_settlement",{p_settlement_id:id,p_reason:reason});
  if(error)redirect("/admin/settlements?error=reject");
  revalidatePath("/admin/settlements");revalidatePath("/merchant/finances");redirect("/admin/settlements?saved=1");
}

export async function postMerchantFinanceCorrection(form: FormData) {
  const {db}=await requireAdminPermission("settlements.manage","/admin/settlements");
  const vendor=String(form.get("vendor_id")||"");const reversal=String(form.get("reversal_of")||"")||null;const amount=reversal?1:Number(form.get("amount"));const note=String(form.get("notes")||"").trim().slice(0,500);const idempotencyKey=String(form.get("idempotency_key")||"");
  if(!/^[0-9a-f-]{36}$/i.test(vendor)||!note||(!reversal&&(!Number.isFinite(amount)||amount===0))||!/^[0-9a-f-]{36}$/i.test(idempotencyKey))redirect("/admin/settlements?error=invalid");
  const {error}=await db.rpc("post_merchant_finance_correction",{p_vendor_id:vendor,p_amount:amount,p_notes:note,p_reversal_of:reversal,p_idempotency_key:idempotencyKey});
  if(error)redirect("/admin/settlements?error=adjustment");
  revalidatePath("/admin/settlements");revalidatePath("/merchant/finances");revalidatePath("/merchant/transactions");redirect("/admin/settlements?saved=1");
}

export async function setVendorFinanceComponents(form: FormData) {
  const { db } = await requireAdminPermission("settlements.manage", "/admin/finances");
  const vendorId = String(form.get("vendor_id") || "");
  if (!/^[0-9a-f-]{36}$/i.test(vendorId)) redirect("/admin/finances?error=invalid");
  const { error } = await db.rpc("set_vendor_finance_components", {
    p_vendor_id: vendorId,
    p_include_tax: form.get("include_tax") === "on",
    p_include_delivery: form.get("include_delivery") === "on",
    p_include_service_fee: form.get("include_service_fee") === "on",
  });
  if (error) redirect(`/admin/finances/${vendorId}?error=components`);
  revalidatePath("/admin/finances");
  revalidatePath(`/admin/finances/${vendorId}`);
  redirect(`/admin/finances/${vendorId}?saved=components`);
}

export async function recordAdminCodReceipt(form: FormData) {
  const { db } = await requireAdminPermission("settlements.manage", "/admin/finances");
  const vendorId = String(form.get("vendor_id") || "");
  const amount = Number(form.get("amount"));
  const reference = String(form.get("reference") || "").trim().slice(0, 160);
  const notes = String(form.get("notes") || "").trim().slice(0, 500);
  const idempotencyKey = String(form.get("idempotency_key") || "");
  const redirectPath = /^[0-9a-f-]{36}$/i.test(vendorId) ? `/admin/finances/${vendorId}` : "/admin/finances";
  if (!/^[0-9a-f-]{36}$/i.test(vendorId) || !Number.isFinite(amount) || amount <= 0 ||
      reference.length < 3 || !/^[0-9a-f-]{36}$/i.test(idempotencyKey)) {
    redirect(`${redirectPath}?error=receipt`);
  }
  const { error } = await db.rpc("record_admin_cod_receipt", {
    p_vendor_id: vendorId,
    p_amount_base: amount,
    p_reference: reference,
    p_notes: notes || null,
    p_idempotency_key: idempotencyKey,
  });
  if (error) redirect(`/admin/finances/${vendorId}?error=receipt`);
  revalidatePath("/admin/finances");
  revalidatePath(`/admin/finances/${vendorId}`);
  revalidatePath("/admin/settlements");
  revalidatePath("/merchant/finances");
  revalidatePath("/merchant/transactions");
  redirect(`/admin/finances/${vendorId}?saved=receipt`);
}

export async function previewMerchantLedgerBackfill(form: FormData) {
  const { db } = await requireAdminPermission("settlements.manage", "/admin/settlements");
  const rawVendor = String(form.get("vendor_id") || "").trim();
  const vendor = rawVendor && /^[0-9a-f-]{36}$/i.test(rawVendor) ? rawVendor : null;
  if (rawVendor && !vendor) redirect("/admin/settlements?error=backfill");
  const rawRate = String(form.get("fallback_rate") || "").trim();
  const rate = rawRate ? Number(rawRate) : null;
  if (rate !== null && (!Number.isFinite(rate) || rate < 0 || rate > 100)) redirect("/admin/settlements?error=backfill");
  const { data, error } = await db.rpc("preview_merchant_ledger_backfill", { p_vendor_id: vendor, p_fallback_rate: rate });
  const run = Array.isArray(data) ? data[0] : data;
  if (error || !run?.run_id) redirect("/admin/settlements?error=backfill");
  revalidatePath("/admin/settlements");
  redirect(`/admin/settlements?backfill=${run.run_id}`);
}

export async function commitMerchantLedgerBackfill(form: FormData) {
  const { db } = await requireAdminPermission("settlements.manage", "/admin/settlements");
  const id = String(form.get("run_id") || "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/settlements?error=backfill");
  const { error } = await db.rpc("commit_merchant_ledger_backfill", { p_run_id: id });
  if (error) redirect(`/admin/settlements?backfill=${id}&error=backfill_commit`);
  revalidatePath("/admin/settlements"); revalidatePath("/merchant/finances"); revalidatePath("/merchant/transactions");
  redirect("/admin/settlements?backfilled=1");
}

export async function createCommissionRule(form: FormData) {
  const { db,user }=await requireAdminPermission("commissions.manage","/admin/commissions");
  const vendor=String(form.get("vendor_id")||"")||null; const category=String(form.get("category_id")||"")||null;
  const rate=Number(form.get("rate_percent")); const fixed=Number(form.get("fixed_fee")||0); const starts=String(form.get("starts_at")||""); const ends=String(form.get("ends_at")||"")||null;
  if((!vendor&&!category)||!Number.isFinite(rate)||rate<0||rate>100||!Number.isFinite(fixed)||fixed<0) redirect("/admin/commissions?error=invalid");
  const {data:rule,error}=await db.from("commission_rules").insert({vendor_id:vendor,category_id:category,rate_percent:rate,fixed_fee:fixed,starts_at:starts||new Date().toISOString(),ends_at:ends,created_by:user.id,is_active:true}).select("id").single();
  if(error||!rule) redirect("/admin/commissions?error=save");
  await db.from("audit_logs").insert({actor_id:user.id,action:"commission_rule_created",entity_type:"commission_rule",entity_id:rule.id,metadata:{vendor_id:vendor,category_id:category,rate_percent:rate,fixed_fee:fixed,starts_at:starts||null,ends_at:ends}});
  revalidatePath("/admin/commissions"); redirect("/admin/commissions?saved=1");
}

export async function deactivateCommissionRule(form: FormData) {
  const {db,user}=await requireAdminPermission("commissions.manage","/admin/commissions");
  const id=String(form.get("rule_id")||"");
  if(!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/commissions?error=invalid");
  const {error}=await db.from("commission_rules").update({is_active:false}).eq("id",id).eq("is_active",true);
  if(error) redirect("/admin/commissions?error=save");
  await db.from("audit_logs").insert({actor_id:user.id,action:"commission_rule_deactivated",entity_type:"commission_rule",entity_id:id});
  revalidatePath("/admin/commissions"); redirect("/admin/commissions?saved=1");
}

export async function updateCategory(form: FormData): Promise<boolean> {
  const { db } = await requireAdminPermission("catalog.manage", "/admin");
  const id = String(form.get("category_id") || "");
  const name = String(form.get("name") || "").trim().slice(0, 100);
  const description = String(form.get("description") || "").trim().slice(0, 1000);
  const image = String(form.get("image_url") || "").trim();
  const sort = Math.trunc(Number(form.get("sort_order") || 0));
  const inventoryMode = String(form.get("default_inventory_mode") || "");
  if (!id || !name || !Number.isInteger(sort) || (image && !isProjectStorageUrl(image)) || (inventoryMode && !isInventoryMode(inventoryMode))) return false;
  const slug = name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 80);
  const { error } = await db.from("categories").update({ name: { ar: name, en: name }, description: { ar: description, en: description }, slug, image_url: image || null, sort_order: sort, default_inventory_mode: inventoryMode || null }).eq("id", id);
  if (error) return false; updateTag("storefront-categories"); revalidatePath("/admin/categories"); revalidatePath("/categories"); revalidatePath(`/categories/${slug}`); return true;
}

export async function setCategoryStatus(form: FormData) {
  const { db } = await requireAdminPermission("catalog.manage", "/admin");
  const id = String(form.get("category_id") || "");
  const active = String(form.get("is_active") || "") === "true";
  if (!id) return;
  const { error } = await db.from("categories").update({ is_active: active }).eq("id", id);
  if (!error) { updateTag("storefront-categories"); revalidatePath("/admin/categories"); revalidatePath("/categories"); }
}

export async function deleteCategory(form: FormData) {
  const { db } = await requireAdminPermission("catalog.manage", "/admin");
  const id = String(form.get("category_id") || "");
  if (!id) return;
  const [{ count: products }, { count: vendors }, { count: assignments }] = await Promise.all([
    db.from("products").select("id", { count: "exact", head: true }).eq("category_id", id),
    db.from("vendors").select("id", { count: "exact", head: true }).eq("category_id", id),
    db.from("vendor_categories").select("vendor_id", { count: "exact", head: true }).eq("category_id", id),
  ]);
  if ((products ?? 0) + (vendors ?? 0) + (assignments ?? 0) > 0) {
    const { error } = await db.from("categories").update({ is_active: false }).eq("id", id);
    if (!error) { updateTag("storefront-categories"); revalidatePath("/admin/categories"); }
    return;
  }
  const { error } = await db.from("categories").delete().eq("id", id);
  if (!error) { updateTag("storefront-categories"); revalidatePath("/admin/categories"); revalidatePath("/categories"); }
}

export async function markNotificationRead(form: FormData) { const {db,user}=await requireUser();const id=String(form.get("notification_id")||"");if(!id)return;await db.from("notifications").update({is_read:true}).eq("id",id).eq("user_id",user.id);revalidatePath("/account/notifications");revalidatePath("/driver/notifications");revalidatePath("/store"); }

export async function markAllNotificationsRead() { const { db, user } = await requireUser(); await db.from("notifications").update({ is_read: true }).eq("user_id", user.id).eq("is_archived", false).eq("is_read", false); revalidatePath("/account/notifications"); revalidatePath("/driver/notifications"); revalidatePath("/store"); }

export async function archiveNotification(form: FormData) { const { db, user } = await requireUser(); const id = String(form.get("notification_id") || "").trim(); if (!id) return; await db.from("notifications").update({ is_archived: true }).eq("id", id).eq("user_id", user.id); revalidatePath("/account/notifications"); revalidatePath("/store"); }

export async function saveNotificationPreferences(form: FormData) {
  const { db, user } = await requireUser();
  const { data: profile } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
  const categoriesByRole: Record<string, string[]> = {
    customer: ["marketing_offers", "order_updates", "payment_updates", "support_updates", "important", "used_market_updates"],
    vendor: ["merchant_orders", "inventory", "sales", "finance", "support_updates", "important", "used_market_updates"],
    admin: ["admin_orders", "admin_merchants", "admin_payments", "admin_settlements", "admin_support", "admin_inventory", "admin_system", "admin_used_market", "important"],
    super_admin: ["admin_orders", "admin_merchants", "admin_payments", "admin_settlements", "admin_support", "admin_inventory", "admin_system", "admin_used_market", "important"],
  };
  const categories = categoriesByRole[String(profile?.role || "")] || [];
  if (!categories.length) redirect("/account?error=notification_preferences");
  const permissionForCategory: Record<string, string> = {
    admin_orders: "orders.manage", admin_merchants: "stores.manage", admin_payments: "payments.manage",
    admin_settlements: "settlements.manage", admin_support: "support.manage", admin_inventory: "inventory.manage", admin_system: "system.manage", admin_used_market: "used_listings.manage",
  };
  let allowedCategories = categories;
  if (profile?.role === "admin") {
    const { data: permissions } = await db.rpc("get_my_staff_permissions");
    const granted = new Set(Array.isArray(permissions) ? permissions : []);
    allowedCategories = categories.filter((category) => !permissionForCategory[category] || granted.has("*") || granted.has(permissionForCategory[category]));
  }
  const consent = profile?.role === "customer" && form.get("marketing_consent") === "on";
  const rows = allowedCategories.map((category) => ({
    user_id: user.id,
    category,
    push_enabled: form.get(`push_${category}`) === "on",
    marketing_consent: category === "marketing_offers" && consent,
    email_enabled: false,
    updated_at: new Date().toISOString(),
  }));
  const { error } = await db.from("notification_preferences").upsert(rows, { onConflict: "user_id,category" });
  if (error) redirect("/account/notifications?error=preferences");
  revalidatePath("/account/notifications");
  revalidatePath("/merchant/notifications");
  revalidatePath("/admin/notifications");
  redirect("/account/notifications?saved=1");
}

export async function moderateProduct(form:FormData){const{db}=await requireAdminPermission("catalog.manage", "/admin");const id=String(form.get("product_id")||"");const active=String(form.get("is_available")||"")==="true";if(!/^[0-9a-f-]{36}$/i.test(id))return;const{error}=await db.from("products").update({is_available:active}).eq("id",id);if(!error){updateTag("storefront-best-selling");revalidatePath("/admin/products");revalidatePath("/products");}}

export async function setProductFeatured(form: FormData) {
  const actionId = crypto.randomUUID();
  const actionStartedAt = performance.now();
  const authzStartedAt = performance.now();
  const { db } = await requireAdminPermission("catalog.manage", "/admin");
  const authzMs = performance.now() - authzStartedAt;
  const productId = String(form.get("product_id") || "").trim();
  const isFeatured = String(form.get("is_featured") || "") === "true";
  if (!/^[0-9a-f-]{36}$/i.test(productId)) redirect("/admin/products?error=featured");
  const updateStartedAt = performance.now();
  const { data, error } = await db.from("products").update({ is_featured: isFeatured }).eq("id", productId).select("id").maybeSingle();
  const updateMs = performance.now() - updateStartedAt;
  if (error || !data) {
    console.error("Featured product update failed", { actionId, errorCode: error?.code ?? null, rowFound: Boolean(data) });
    logServerPerformance("matjark_set_product_featured", {
      actionId,
      requestId: actionId,
      actionName: "setProductFeatured",
      pathname: "/admin/products",
      stageName: "product-update",
      outcome: "update-failed",
      authzMs: Number(authzMs.toFixed(1)),
      updateMs: Number(updateMs.toFixed(1)),
      ...summarizeSupabaseFetches(getSupabaseFetchSnapshot(db)),
      supabaseRequests: getSupabaseFetchSnapshot(db).requests,
      totalMs: Number((performance.now() - actionStartedAt).toFixed(1)),
      errorCode: error?.code ?? null,
    });
    redirect("/admin/products?error=featured");
  }
  const revalidationStartedAt = performance.now();
  revalidatePath("/admin/products");
  revalidatePath("/store");
  revalidatePath("/products");
  logServerPerformance("matjark_set_product_featured", {
    actionId,
    requestId: actionId,
    actionName: "setProductFeatured",
    pathname: "/admin/products",
    stageName: "revalidation-and-response",
    outcome: "updated",
    targetFeatured: isFeatured,
    authzMs: Number(authzMs.toFixed(1)),
    updateMs: Number(updateMs.toFixed(1)),
    revalidationMs: Number((performance.now() - revalidationStartedAt).toFixed(1)),
    ...summarizeSupabaseFetches(getSupabaseFetchSnapshot(db)),
    supabaseRequests: getSupabaseFetchSnapshot(db).requests,
    totalMs: Number((performance.now() - actionStartedAt).toFixed(1)),
  });
}

export async function importAdminProducts() {
  await requireAdminPermission("catalog.manage", "/admin/products/import-export");
  redirect("/admin/products/import-export?error=preview_required");
}
export async function deleteAdminProduct(form: FormData): Promise<void> {
  const { db } = await requireAdminPermission("catalog.manage", "/admin");
  const id = String(form.get("product_id") || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/products?error=delete");
  const { data, error } = await db.rpc("admin_bulk_delete_products", {
    p_product_ids: [id],
    p_delete_all: false,
  });
  if (error) {
    console.error("[admin/delete-product] RPC failed", { code: error.code, message: error.message });
    redirect("/admin/products?error=delete");
  }
  const result = data as { deleted_count?: number; archived_count?: number; already_deleted_count?: number; missing_count?: number } | null;
  if (!result || Number(result.missing_count || 0) > 0) redirect("/admin/products?error=delete");
  updateTag("storefront-best-selling");
  revalidatePath("/admin/products");
  revalidatePath("/admin/stores");
  revalidatePath("/admin/merchants");
  revalidatePath("/admin");
  revalidatePath("/merchant/products");
  revalidatePath("/products");
  revalidatePath("/store");
  revalidatePath("/search");
  revalidatePath("/categories");
  revalidatePath("/sitemap.xml");
  if (Number(result.already_deleted_count || 0) > 0) redirect("/admin/products?already_deleted=1");
  if (Number(result.archived_count || 0) > 0) redirect("/admin/products?archived=1");
  redirect("/admin/products?deleted=1");
}

export async function bulkDeleteAdminProducts(form: FormData): Promise<void> {
  const { db } = await requireAdminPermission("catalog.manage", "/admin");
  const deleteAll = String(form.get("delete_all") || "") === "true";
  const ids = form.getAll("product_id").map((value) => String(value).trim());
  if ((!deleteAll && (!ids.length || ids.length > 500 || ids.some((id) => !/^[0-9a-f-]{36}$/i.test(id)))) ||
      (deleteAll && ids.length > 0)) {
    redirect("/admin/products?error=delete");
  }

  const { data, error } = await db.rpc("admin_bulk_delete_products", {
    p_product_ids: deleteAll ? null : ids,
    p_delete_all: deleteAll,
  });
  if (error) {
    console.error("[admin/bulk-delete-products] RPC failed", { code: error.code, message: error.message });
    redirect("/admin/products?error=delete");
  }
  const result = data as { deleted_count?: number; archived_count?: number; already_deleted_count?: number; missing_count?: number } | null;
  if (!result) redirect("/admin/products?error=delete");
  updateTag("storefront-best-selling");

  revalidatePath("/admin/products");
  revalidatePath("/admin/stores");
  revalidatePath("/admin/merchants");
  revalidatePath("/admin");
  revalidatePath("/merchant/products");
  revalidatePath("/products");
  revalidatePath("/store");
  revalidatePath("/search");
  revalidatePath("/categories");
  revalidatePath("/sitemap.xml");
  const deleted = Math.max(0, Math.trunc(Number(result.deleted_count) || 0));
  const archived = Math.max(0, Math.trunc(Number(result.archived_count) || 0));
  const alreadyDeleted = Math.max(0, Math.trunc(Number(result.already_deleted_count) || 0));
  const missing = Math.max(0, Math.trunc(Number(result.missing_count) || 0));
  redirect(`/admin/products?bulk_deleted=${deleted}&bulk_archived=${archived}&bulk_already_deleted=${alreadyDeleted}&bulk_missing=${missing}`);
}
export async function deleteAdminStore(form: FormData): Promise<void> {
  const { db } = await requireSuperAdmin("/admin/stores");
  const id = String(form.get("vendor_id") || "").trim();
  const returnTo = form.get("return_to") === "/admin/merchants" ? "/admin/merchants" : "/admin/stores";
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect(`${returnTo}?error=delete_failed`);

  const { data, error } = await db.rpc("admin_delete_vendor", { p_vendor_id: id });
  if (error) {
    console.error("[admin/delete-store] RPC failed", { code: error.code, message: error.message });
    redirect(`${returnTo}?error=delete_failed`);
  }
  if (data !== "deleted") {
    redirect(`${returnTo}?error=${data === "linked" ? "delete_linked" : "delete_missing"}`);
  }

  revalidatePath("/admin/stores");
  revalidatePath("/admin/merchants");
  revalidatePath("/admin/finances");
  revalidatePath("/stores");
  revalidatePath("/products");
  revalidatePath("/categories");
  revalidatePath("/search");
  revalidatePath("/sitemap.xml");
  redirect(`${returnTo}?deleted=1`);
}

export async function deleteMerchantAccount(form: FormData): Promise<void> {
  const { db } = await requireSuperAdmin("/admin/employees");
  const id = String(form.get("profile_id") || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/employees?error=delete_failed");

  const { data, error } = await db.rpc("admin_delete_merchant_account", { p_profile_id: id });
  if (error) {
    console.error("[admin/delete-merchant] RPC failed", { code: error.code, message: error.message });
    redirect("/admin/employees?error=delete_failed");
  }
  if (data !== "deleted") {
    redirect(data === "linked" ? "/admin/employees?error=delete_linked" : "/admin/employees?error=delete_missing");
  }

  revalidatePath("/admin/employees");
  revalidatePath("/admin/merchants");
  revalidatePath("/admin/stores");
  redirect("/admin/employees?deleted=1");
}
export async function toggleVendor(form: FormData) {
  const { db, user } = await requireAdminPermission("stores.manage", "/admin");
  const id = String(form.get("vendor_id") || "");
  const open = String(form.get("is_open") || "") === "true";
  if (!id) return;
  const { data: vendor, error } = await db.from("vendors").update({ is_open: open })
    .eq("id", id).eq("status", "approved").select("id,slug").maybeSingle();
  if (error || !vendor) return;
  await db.from("audit_logs").insert({ actor_id: user.id, action: open ? "store_opened" : "store_closed", entity_type: "vendor", entity_id: id });
  revalidatePath("/admin/merchants");
  revalidatePath("/admin/stores");
  revalidatePath("/stores");
  revalidatePath("/products");
  revalidatePath("/categories");
  revalidatePath("/search");
  revalidatePath("/sitemap.xml");
  if (vendor.slug) revalidatePath(`/stores/${vendor.slug}`);
}

export async function setCustomerActive(form: FormData) {
  const { db, user } = await requireAdminPermission("customers.manage", "/admin");
  const id = String(form.get("customer_id") || "").trim();
  const active = String(form.get("is_active") || "") === "true";
  if (!id || id === user.id) return;
  const admin = createAdminClient();
  if (!admin) redirect("/admin/customers?error=setup");
  const { data: customer } = await admin.from("profiles").select("id,is_active").eq("id", id).eq("role", "customer").maybeSingle();
  if (!customer) redirect("/admin/customers?error=missing");
  const { error: authError } = await admin.auth.admin.updateUserById(id, { ban_duration: active ? "none" : "876000h" });
  if (authError) redirect("/admin/customers?error=auth");
  const { data, error } = await db.rpc("admin_set_customer_active", { p_customer_id: id, p_active: active });
  if (error || data !== true) {
    await admin.auth.admin.updateUserById(id, { ban_duration: customer.is_active ? "none" : "876000h" });
    redirect("/admin/customers?error=save");
  }
  revalidatePath("/admin/customers");
}

export async function inviteCustomerAccount(form: FormData) {
  const { db, user } = await requireSuperAdmin("/admin/customers");
  const fullName = String(form.get("full_name") || "").trim().slice(0, 100);
  const email = String(form.get("email") || "").trim().toLowerCase().slice(0, 254);
  if (!fullName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) redirect("/admin/customers?error=invalid");
  const admin = createAdminClient();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://matjark.store";
  if (!admin) redirect("/admin/customers?error=setup");
  const callback = (() => { try { const value = new URL("/auth/callback", appUrl); return ["http:", "https:"].includes(value.protocol) ? value : null; } catch { return null; } })();
  if (!callback) redirect("/admin/customers?error=setup");
  callback.searchParams.set("next", "/account");
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { data: { full_name: fullName, role: "customer" }, redirectTo: callback.toString() });
  if (error || !data.user) redirect(`/admin/customers?error=${error?.code === "email_exists" ? "exists" : "invite"}`);
  const { error: profileError } = await admin.from("profiles").update({ full_name: fullName, role: "customer", is_active: true }).eq("id", data.user.id);
  if (profileError) {
    await admin.auth.admin.deleteUser(data.user.id);
    redirect("/admin/customers?error=profile");
  }
  await db.from("audit_logs").insert({ actor_id: user.id, action: "customer_account_invited", entity_type: "profile", entity_id: data.user.id, metadata: { email } });
  revalidatePath("/admin/customers");
  redirect("/admin/customers?invited=1");
}

export async function updateCustomerAdminProfile(form: FormData) {
  const { db, user } = await requireAdminPermission("customers.manage", "/admin");
  const id = String(form.get("customer_id") || "").trim();
  const fullName = String(form.get("full_name") || "").trim().slice(0, 100);
  const phone = String(form.get("phone") || "").trim().slice(0, 30);
  if (!id || !fullName) redirect("/admin/customers?error=invalid");
  const { data: customer } = await db.from("profiles").select("id").eq("id", id).eq("role", "customer").maybeSingle();
  if (!customer) redirect("/admin/customers?error=missing");
  const { error } = await db.from("profiles").update({ full_name: fullName, phone: phone || null }).eq("id", id).eq("role", "customer");
  if (error) redirect(`/admin/customers/${id}?error=save`);
  await db.from("audit_logs").insert({ actor_id: user.id, action: "customer_profile_updated", entity_type: "profile", entity_id: id, metadata: { fields: ["full_name", "phone"] } });
  revalidatePath("/admin/customers");
  revalidatePath(`/admin/customers/${id}`);
  redirect(`/admin/customers/${id}?saved=1`);
}
const storeUuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseStoreJson(form: FormData, key: string, fallback: unknown) {
  const raw = String(form.get(key) ?? "").trim();
  if (!raw) return fallback;
  if (raw.length > 20000) throw new Error("invalid");
  return JSON.parse(raw) as unknown;
}

function storeValuesFromForm(form: FormData, creating = false) {
  const values: Record<string, unknown> = {};
  const read = (key: string, maxLength: number) => {
    if (!form.has(key)) return undefined;
    const value = String(form.get(key) ?? "").trim();
    if (value.length > maxLength) throw new Error(creating ? "length" : "invalid");
    return value;
  };
  const business_name = read("business_name", 120);
  const owner_name = read("owner_name", 120);
  const email = read("email", 160)?.toLowerCase();
  const rawPhone = read("phone", 60);
  const phone = rawPhone === undefined ? undefined : normalizeStorePhone(rawPhone);
  const store_address = read("store_address", 240);
  const latitudeText = read("latitude", 32);
  const longitudeText = read("longitude", 32);
  const descriptionText = read("description", 2000);
  const logo_url = read("logo_url", 2048);
  const banner_url = read("banner_url", 2048);
  const category_ids = [...new Set(form.getAll("category_ids").map(String).filter((value) => storeUuidPattern.test(value)))];

  if (business_name !== undefined && business_name) values.business_name = business_name;
  if (owner_name !== undefined && owner_name) values.owner_name = owner_name;
  if (email !== undefined && email) values.email = email;
  if (phone !== undefined && phone) values.phone = phone;
  if (store_address !== undefined && store_address) values.store_address = store_address;
  if (latitudeText !== undefined || longitudeText !== undefined) {
    const latitude = latitudeText?.trim() ? Number(latitudeText) : null;
    const longitude = longitudeText?.trim() ? Number(longitudeText) : null;
    if (latitude === null && longitude === null) {
      values.latitude = null;
      values.longitude = null;
    } else if (latitude !== null && longitude !== null && isValidCoordinates({ latitude, longitude })) {
      values.latitude = latitude;
      values.longitude = longitude;
    } else {
      throw new Error("invalid");
    }
  }
  if (descriptionText !== undefined) values.description = { ar: descriptionText, en: descriptionText };

  if (form.has("slug")) {
    const slug = String(form.get("slug") || "").trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 90) {
      throw new Error(creating ? "invalid" : "slug");
    }
    values.slug = slug;
  }
  for (const key of ["city", "region", "specialization"] as const) {
    const value = read(key, key === "specialization" ? 120 : 100);
    if (value !== undefined) values[key] = value || null;
  }
  if (logo_url) values.logo_url = logo_url;
  if (banner_url) values.banner_url = banner_url;
  if (form.has("is_open")) values.is_open = form.getAll("is_open").some((value) => value === "true" || value === "on");
  if (creating && form.has("additional_phones")) {
    const phones = String(form.get("additional_phones") || "").split(/[\n,]+/).map((value) => value.trim()).filter(Boolean);
    values.additional_phones = phones;
  }

  if (creating || form.has("commercial_register")) values.commercial_register = String(form.get("commercial_register") || "").trim();
  if (creating || form.has("tax_number")) values.tax_number = String(form.get("tax_number") || "").trim();
  if (creating || form.has("national_id_front_url")) values.national_id_front_url = String(form.get("national_id_front_url") || "").trim();
  if (creating || form.has("national_id_back_url")) values.national_id_back_url = String(form.get("national_id_back_url") || "").trim();
  if (creating || form.has("documents")) values.documents = parseStoreJson(form, "documents", []);
  if (creating || form.has("settings")) values.settings = parseStoreJson(form, "settings", {});
  if (creating || form.has("social_links")) values.social_links = parseStoreJson(form, "social_links", {});
  if (form.has("rejection_reason")) values.rejection_reason = String(form.get("rejection_reason") || "").trim();

  const additional_phones = Array.isArray(values.additional_phones)
    ? (values.additional_phones as string[]).map(normalizeStorePhone)
    : [];
  const validEmail = !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const validPhones = [phone, ...additional_phones].filter((value): value is string => Boolean(value)).every(isValidStorePhone);
  if (creating && (!business_name || !owner_name || !email || !phone || !store_address)) {
    throw new Error("required");
  }
  if (!category_ids.length) throw new Error(creating ? "category" : "invalid");
  if (!validEmail) throw new Error(creating ? "email" : "invalid");
  if (!validPhones) throw new Error(creating ? "phone" : "invalid");
  if ((business_name !== undefined && business_name.length > 120)
    || (owner_name !== undefined && owner_name.length > 120)
    || (store_address !== undefined && store_address.length > 240)
    || additional_phones.some((value) => value.length > 30)
    || String(values.commercial_register || "").length > 80 || String(values.tax_number || "").length > 80
    || String(values.rejection_reason || "").length > 500) {
    throw new Error(creating ? "length" : "invalid");
  }
  if ((creating && (!values.commercial_register || !values.tax_number || !values.national_id_front_url || !values.national_id_back_url))
    || (logo_url && !isProjectStorageUrl(logo_url)) || (banner_url && !isProjectStorageUrl(banner_url))
    || values.social_links !== undefined && (!values.social_links || typeof values.social_links !== "object" || Array.isArray(values.social_links))
    || values.documents !== undefined && (!Array.isArray(values.documents) || JSON.stringify(values.documents).length > 20000)
    || values.settings !== undefined && (!values.settings || typeof values.settings !== "object" || Array.isArray(values.settings))) {
    throw new Error(creating && (!values.national_id_front_url || !values.national_id_back_url) ? "documents" : "invalid");
  }
  if (creating) {
    const nationalIdFront = String(values.national_id_front_url);
    const nationalIdBack = String(values.national_id_back_url);
    if (!storeUuidPattern.test(String(form.get("owner_id") || ""))
      || !nationalIdFront.startsWith(`${String(form.get("owner_id"))}/stores/`)
      || !nationalIdBack.startsWith(`${String(form.get("owner_id"))}/stores/`)
      || nationalIdFront.includes("..") || nationalIdBack.includes("..")) throw new Error("documents");
  }
  for (const key of ["national_id_front_url", "national_id_back_url"] as const) {
    const value = values[key];
    if (typeof value === "string" && value && !isProjectStorageUrl(value)
      && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/stores\/[^/]+$/i.test(value)) {
      throw new Error(creating ? "documents" : "invalid");
    }
  }
  return { values, category_ids };
}

export async function searchAdminStoreOwners(query: string) {
  const { db } = await requireAdminPermission("stores.manage", "/admin");
  const { data, error } = await db.rpc("search_admin_store_owners", { p_query: query.trim().slice(0, 120) });
  if (error) return { ok: false as const, owners: [] };
  return { ok: true as const, owners: data ?? [] };
}

export async function updateAdminStore(form: FormData): Promise<{ ok: boolean; error?: string }> {
  const { db } = await requireAdminPermission("stores.manage", "/admin");
  const id = String(form.get("vendor_id") || "").trim();
  if (!storeUuidPattern.test(id)) return { ok: false, error: "invalid" };
  try {
    const { values, category_ids } = storeValuesFromForm(form);
    const requestedOwner = String(form.get("owner_id") || "").trim();
    const owner_id = requestedOwner && storeUuidPattern.test(requestedOwner) ? requestedOwner : null;
    if (requestedOwner && !owner_id) return { ok: false, error: "invalid" };
    const { data: currentStore, error: currentStoreError } = await db
      .from("vendors")
      .select("slug")
      .eq("id", id)
      .maybeSingle();
    if (currentStoreError || !currentStore) {
      console.error("[admin/update-store] Current slug lookup failed", { code: currentStoreError?.code });
      return { ok: false, error: "save" };
    }
    const { error } = await db.rpc("update_admin_store_details", {
      p_vendor_id: id,
      p_values: values,
      p_category_ids: category_ids,
      p_owner_id: owner_id,
    });
    if (error) {
      if (error.code === "23505") return { ok: false, error: "duplicate" };
      if (error.code === "23514" && error.message.includes("Select one destination category")) {
        return { ok: false, error: "category_target" };
      }
      return { ok: false, error: "save" };
    }
    const slug = String(values.slug || "");
    revalidatePath("/admin/stores"); revalidatePath(`/admin/stores/${id}`);
    revalidatePath("/stores");
    if (currentStore.slug) revalidatePath(`/stores/${currentStore.slug}`);
    if (slug) revalidatePath(`/stores/${slug}`);
    revalidatePath("/categories"); revalidatePath("/categories/[slug]", "page");
    revalidatePath("/admin/categories"); revalidatePath("/admin/products");
    revalidatePath("/products"); revalidatePath("/products/[slug]", "page");
    revalidatePath("/search");
    revalidatePath("/sitemap.xml");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof SyntaxError ? "invalid" : error instanceof Error ? error.message : "invalid" };
  }
}

export async function updateAdminStoreMedia(form: FormData): Promise<{ ok: boolean; error?: string }> {
  const { db } = await requireAdminPermission("stores.manage", "/admin");
  const id = String(form.get("vendor_id") || "").trim();
  const logo_url = String(form.get("logo_url") || "").trim();
  const banner_url = String(form.get("banner_url") || "").trim();
  if (!storeUuidPattern.test(id) || (logo_url && !isProjectStorageUrl(logo_url)) || (banner_url && !isProjectStorageUrl(banner_url))) {
    return { ok: false, error: "invalid" };
  }
  const { error } = await db.rpc("update_admin_store_media", {
    p_vendor_id: id,
    p_logo_url: logo_url || null,
    p_banner_url: banner_url || null,
  });
  if (error) return { ok: false, error: "save" };
  revalidatePath("/admin/stores");
  revalidatePath(`/admin/stores/${id}`);
  revalidatePath("/stores");
  revalidatePath("/products");
  revalidatePath("/categories");
  revalidatePath("/search");
  revalidatePath("/sitemap.xml");
  return { ok: true };
}

export async function requestAdminStoreOwnerEmailChange(form: FormData) {
  const { db } = await requireSuperAdmin("/admin/stores");
  const id = String(form.get("vendor_id") || "").trim();
  const email = String(form.get("new_email") || "").trim().toLowerCase();
  if (!storeUuidPattern.test(id) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    if (storeUuidPattern.test(id)) redirect(`/admin/stores/${id}?error=email_invalid`);
    redirect("/admin/stores?error=email_invalid");
  }
  const { error } = await db.rpc("request_admin_store_owner_email_change", {
    p_vendor_id: id,
    p_new_email: email,
  });
  if (error) redirect(`/admin/stores/${id}?error=${error.code === "23505" ? "email_duplicate" : "email_request"}`);
  revalidatePath(`/admin/stores/${id}`);
  redirect(`/admin/stores/${id}?email_change=requested`);
}

export async function startMyStoreOwnerEmailChange(form: FormData) {
  const { db } = await requireUser("/account/profile");
  const requestId = String(form.get("request_id") || "").trim();
  if (!storeUuidPattern.test(requestId)) redirect("/account/profile?email_error=invalid");
  const { data: request, error: requestError } = await db.rpc("get_my_store_email_change", {
    p_request_id: requestId,
  }).maybeSingle();
  const newEmail = request !== null && typeof request === "object"
    && "new_email" in request && typeof request.new_email === "string"
    ? request.new_email
    : null;
  if (requestError || !newEmail) redirect("/account/profile?email_error=expired");
  const { error: authError } = await db.auth.updateUser({ email: newEmail });
  if (authError) redirect("/account/profile?email_error=send");
  const { error: markError } = await db.rpc("mark_my_store_email_change_sent", {
    p_request_id: requestId,
  });
  revalidatePath("/account/profile");
  redirect(`/account/profile?email_sent=1${markError ? "&email_tracking=error" : ""}`);
}

export async function createAdminStore(form: FormData): Promise<{ ok: boolean; id?: string; error?: string }> {
  const { db } = await requireAdminPermission("stores.manage", "/admin");
  const requestId = String(form.get("request_id") || "").trim();
  const owner_id = String(form.get("owner_id") || "").trim();
  if (!storeUuidPattern.test(requestId) || !storeUuidPattern.test(owner_id)) return { ok: false, error: "invalid" };
  try {
    const { values, category_ids } = storeValuesFromForm(form, true);
    const { data, error } = await db.rpc("create_admin_store", {
      p_request_id: requestId,
      p_owner_id: owner_id,
      p_values: values,
      p_category_ids: category_ids,
    });
    if (error || typeof data !== "string") {
      return { ok: false, error: error?.code === "23505" ? "duplicate" : error?.code === "23514" ? "owner" : "save" };
    }
    revalidatePath("/admin/stores"); revalidatePath("/admin/merchants");
    return { ok: true, id: data };
  } catch (error) {
    if (error instanceof Error && ["required", "category", "email", "phone", "documents", "length"].includes(error.message)) {
      return { ok: false, error: error.message };
    }
    if (error instanceof SyntaxError || error instanceof Error && error.message === "invalid") {
      return { ok: false, error: "invalid" };
    }
    console.error("[admin/create-store] Validation or RPC handling failed", {
      message: error instanceof Error ? error.message : "unknown error",
    });
    return { ok: false, error: "save" };
  }
}

export async function createAdminStoreOwner(form: FormData): Promise<{
  ok: boolean;
  owner?: { id: string; full_name: string; email: string; phone: string | null };
  created?: boolean;
  error?: string;
}> {
  const { db, user } = await requireAdminPermission("stores.manage", "/admin");
  const fullName = String(form.get("owner_name") || "").trim();
  const email = String(form.get("email") || "").trim().toLowerCase();
  if (!fullName || fullName.length > 120 || email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "invalid" };
  }

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "setup" };

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://matjark.store";
  let redirectTo: string;
  try {
    const callback = new URL("/auth/callback", appUrl);
    if (!["http:", "https:"].includes(callback.protocol)) return { ok: false, error: "setup" };
    callback.searchParams.set("next", "/become-merchant");
    redirectTo = callback.toString();
  } catch {
    return { ok: false, error: "setup" };
  }

  const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
    redirectTo,
  });
  let owner: { id: string; full_name: string | null; email: string; phone: string | null } | null = null;
  let created = false;

  if (inviteError?.code === "email_exists") {
    const { data: existingProfile, error: profileLookupError } = await admin
      .from("profiles")
      .select("id,full_name,email,phone,role,is_active")
      .eq("email", email)
      .maybeSingle();
    if (profileLookupError) {
      console.error("[admin/create-store-owner] Existing profile lookup failed", { code: profileLookupError.code });
      return { ok: false, error: "profile" };
    }
    if (!existingProfile || existingProfile.role !== "vendor" || !existingProfile.is_active) {
      return { ok: false, error: "exists" };
    }
    const { data: existingStore, error: storeLookupError } = await admin
      .from("vendors")
      .select("id")
      .eq("owner_id", existingProfile.id)
      .maybeSingle();
    if (storeLookupError) {
      console.error("[admin/create-store-owner] Existing store lookup failed", { code: storeLookupError.code });
      return { ok: false, error: "profile" };
    }
    if (existingStore) return { ok: false, error: "exists" };
    owner = {
      id: existingProfile.id,
      full_name: existingProfile.full_name,
      email: existingProfile.email,
      phone: existingProfile.phone,
    };
  } else {
    if (inviteError || !invited.user) {
      console.error("[admin/create-store-owner] Invitation failed", { code: inviteError?.code });
      return { ok: false, error: "invite" };
    }

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .update({ full_name: fullName, role: "vendor", is_active: true })
      .eq("id", invited.user.id)
      .select("id,full_name,email,phone")
      .maybeSingle();
    if (profileError || !profile) {
      const { error: cleanupError } = await admin.auth.admin.deleteUser(invited.user.id);
      if (cleanupError) {
        console.error("[admin/create-store-owner] Failed to remove incomplete invited user", { code: cleanupError.code });
      }
      console.error("[admin/create-store-owner] Profile activation failed", { code: profileError?.code });
      return { ok: false, error: "profile" };
    }
    owner = profile;
    created = true;
    const { error: auditError } = await db.from("audit_logs").insert({
      actor_id: user.id,
      action: "merchant_account_invited",
      entity_type: "profile",
      entity_id: profile.id,
      metadata: { email, role: "vendor" },
    });
    if (auditError) console.error("[admin/create-store-owner] Audit log failed", { code: auditError.code });
    revalidatePath("/admin/employees");
  }

  if (!owner) return { ok: false, error: "profile" };
  return {
    ok: true,
    created,
    owner: {
      id: owner.id,
      full_name: owner.full_name || fullName,
      email: owner.email || email,
      phone: owner.phone,
    },
  };
}

export async function setAdminStoreApproval(form: FormData) {
  const { db } = await requireSuperAdmin();
  const id = String(form.get("vendor_id") || "").trim();
  const status = String(form.get("status") || "");
  const rejection_reason = String(form.get("rejection_reason") || "").trim().slice(0, 500);
  if (!storeUuidPattern.test(id) || !["approved", "rejected", "pending"].includes(status)) return;
  const { error } = await db.rpc("set_admin_store_approval", {
    p_vendor_id: id,
    p_status: status,
    p_rejection_reason: rejection_reason || null,
  });
  if (error) redirect(`/admin/stores/${id}?error=status_save`);
  revalidatePath("/admin/stores");
  revalidatePath(`/admin/stores/${id}`);
  revalidatePath("/stores");
  redirect(`/admin/stores/${id}?status=saved`);
}

export async function archiveAdminStore(form: FormData) {
  const { db, user } = await requireSuperAdmin();
  const id = String(form.get("vendor_id") || "").trim();
  if (!id) redirect("/admin/stores?error=archive");
  const { error } = await db.from("vendors").update({ status: "archived", is_open: false }).eq("id", id);
  if (error) redirect(`/admin/stores/${id}?error=archive`);
  await db.from("audit_logs").insert({ actor_id: user.id, action: "store_archived", entity_type: "vendor", entity_id: id });
  revalidatePath("/admin/stores"); revalidatePath("/admin/merchants"); revalidatePath(`/admin/stores/${id}`); revalidatePath("/stores"); revalidatePath("/products"); revalidatePath("/categories"); revalidatePath("/search"); revalidatePath("/sitemap.xml");
  redirect(`/admin/stores/${id}?archived=1`);
}
export async function setAdminOrderStatus(form: FormData) {
  const { db } = await requireAdminPermission("orders.manage", "/admin");
  const id = String(form.get("order_id") || "");
  const status = String(form.get("status") || "");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !EDITABLE_ORDER_STATUSES.some((value) => value === status)) {
    redirect(orderStatusRedirect(form, "admin", id, "error"));
  }
  if (status === "out_for_delivery" && !(await orderHasAssignedDriver(db, id))) {
    redirect(orderStatusRedirect(form, "admin", id, "driver_required"));
  }
  const { error } = await db.rpc("transition_order_status", { p_order_id: id, p_status: status });
  if (error) redirect(orderStatusRedirect(form, "admin", id, "error"));
  updateTag("storefront-best-selling");
  revalidatePath("/admin/orders");
  revalidatePath("/merchant/orders");
  revalidatePath("/account/orders");
  revalidatePath(`/orders/${id}`);
  redirect(orderStatusRedirect(form, "admin", id, "updated"));
}

export async function assignDriverToOrder(form: FormData) {
  const { db } = await requireAdminPermission("drivers.manage", "/admin");
  const orderId = String(form.get("order_id") || "").trim();
  const driverId = String(form.get("driver_id") || "").trim();
  const returnTo = String(form.get("return_to") || "") === "/admin/drivers" ? "/admin/drivers" : `/admin/orders/${encodeURIComponent(orderId)}`;
  if (!/^[0-9a-f-]{36}$/i.test(orderId) || (driverId && !/^[0-9a-f-]{36}$/i.test(driverId))) {
    redirect(`${returnTo}?driver_error=1`);
  }
  const { error } = await db.rpc("assign_order_driver", { p_order_id: orderId, p_driver_id: driverId || null });
  if (error) redirect(`${returnTo}?driver_error=1`);
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${orderId}`);
  revalidatePath("/driver");
  revalidatePath(`/driver/orders/${orderId}`);
  revalidatePath(`/orders/${orderId}`);
  redirect(`${returnTo}?driver_updated=1`);
}

export async function submitDriverApplication(form: FormData): Promise<{ ok: true } | { ok: false; reason: "invalid" | "documents" | "duplicate" | "submit" }> {
  const { db, user } = await requireUser("/driver/register");
  const applicationId = String(form.get("application_id") || "").trim();
  const fullName = String(form.get("full_name") || "").trim();
  const phone = String(form.get("phone") || "").trim();
  const email = String(form.get("email") || "").trim().toLowerCase();
  const governorate = String(form.get("governorate") || "").trim();
  const district = String(form.get("district") || "").trim();
  const homeAddress = String(form.get("home_address") || "").trim();
  const vehicleType = String(form.get("vehicle_type") || "");
  const vehicleModel = String(form.get("vehicle_model") || "").trim();
  const plateNumber = String(form.get("plate_number") || "").trim();
  const workAreas = String(form.get("work_areas") || "").split(/[\n,،]/).map((value) => value.trim()).filter(Boolean).slice(0, 20);
  let documents: unknown;
  try { documents = JSON.parse(String(form.get("documents") || "[]")); } catch { return { ok: false, reason: "documents" }; }
  if (!/^[0-9a-f-]{36}$/i.test(applicationId) || fullName.length < 2 || phone.replace(/\D/g, "").length < 8 || !email || governorate.length < 2 || district.length < 2 || homeAddress.length < 5 || !["motorcycle", "car", "van", "bicycle", "other"].includes(vehicleType) || !vehicleModel || !plateNumber || !Array.isArray(documents)) {
    return { ok: false, reason: "invalid" };
  }
  const uploadedDocuments = documents as Array<{ document_type?: unknown; storage_path?: unknown; content_type?: unknown; file_size_bytes?: unknown }>;
  const requiredDocumentTypes = new Set(["profile_photo", "national_id", "driving_license", "vehicle_license"]);
  const validatedDocuments: Array<{ storage_path: string; content_type: string; file_size_bytes: number }> = [];
  if (uploadedDocuments.length !== 4) return { ok: false, reason: "documents" };
  for (const document of uploadedDocuments) {
    if (typeof document.document_type !== "string" || !requiredDocumentTypes.delete(document.document_type)
      || typeof document.storage_path !== "string" || !document.storage_path.startsWith(`${user.id}/${applicationId}/`)
      || typeof document.content_type !== "string" || !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(document.content_type)
      || !Number.isSafeInteger(document.file_size_bytes) || Number(document.file_size_bytes) < 1 || Number(document.file_size_bytes) > 8 * 1024 * 1024) {
      return { ok: false, reason: "documents" };
    }
    validatedDocuments.push({ storage_path: document.storage_path, content_type: document.content_type, file_size_bytes: Number(document.file_size_bytes) });
  }
  if (requiredDocumentTypes.size > 0) return { ok: false, reason: "documents" };
  const documentChecks = await Promise.all(validatedDocuments.map(async (document) => {
    const { data: file, error: downloadError } = await db.storage.from("driver-documents").download(document.storage_path);
    if (downloadError || !file || file.size !== document.file_size_bytes) return false;
    const detected = await fileTypeFromBuffer(new Uint8Array(await file.arrayBuffer()));
    return detected?.mime === document.content_type;
  }));
  if (documentChecks.some((isValid) => !isValid)) return { ok: false, reason: "documents" };
  const previousDocuments = await db.from("driver_applications").select("id").eq("id", applicationId).eq("applicant_id", user.id).maybeSingle();
  if (previousDocuments.error) return { ok: false, reason: "submit" };
  const priorDocumentResult = previousDocuments.data?.id
    ? await db.from("driver_documents").select("storage_path").eq("application_id", applicationId)
    : { data: [], error: null };
  if (priorDocumentResult.error) return { ok: false, reason: "submit" };
  const oldDocumentPaths = (priorDocumentResult.data ?? []).map((document) => document.storage_path);
  const { error } = await db.rpc("submit_driver_application", {
    p_application_id: applicationId, p_full_name: fullName, p_phone: phone, p_email: email,
    p_governorate: governorate, p_district: district, p_home_address: homeAddress,
    p_vehicle_type: vehicleType, p_vehicle_model: vehicleModel, p_plate_number: plateNumber,
    p_work_areas: workAreas, p_documents: documents, p_terms_accepted: form.get("terms") === "on",
  });
  if (error) return { ok: false, reason: error.code === "23505" ? "duplicate" : "submit" };
  if (oldDocumentPaths.length) {
    const { error: cleanupError } = await db.storage.from("driver-documents").remove(oldDocumentPaths);
    if (cleanupError) console.error("Old private driver documents could not be removed after resubmission", { code: cleanupError.name });
  }
  revalidatePath("/driver/register");
  revalidatePath("/admin/drivers");
  revalidatePath("/admin");
  return { ok: true };
}

export async function reviewDriverApplication(form: FormData) {
  const { db } = await requireAdminPermission("drivers.manage", "/admin/drivers");
  const applicationId = String(form.get("application_id") || "").trim();
  const action = String(form.get("review_action") || "");
  const note = String(form.get("review_note") || "").trim().slice(0, 1200);
  if (!/^[0-9a-f-]{36}$/i.test(applicationId) || !["approve", "reject", "needs_info"].includes(action)) redirect("/admin/drivers?error=review");
  if ((action === "reject" || action === "needs_info") && !note) redirect(`/admin/drivers/${applicationId}?error=review_note`);
  const { error } = await db.rpc("review_driver_application", { p_application_id: applicationId, p_action: action, p_note: note || null });
  if (error) {
    console.error("Driver application review failed", { code: error.code, action });
    const errorKey = error.code === "P0002" ? "review_state" : error.code === "42501" ? "review_account" : "review";
    redirect(`/admin/drivers/${applicationId}?error=${errorKey}`);
  }
  revalidatePath("/admin/drivers"); revalidatePath(`/admin/drivers/${applicationId}`); revalidatePath("/driver"); revalidatePath("/driver/register");
  redirect(`/admin/drivers/${applicationId}?reviewed=1`);
}

export async function setDriverAccountActive(form: FormData) {
  const { db } = await requireAdminPermission("drivers.manage", "/admin/drivers");
  const driverId = String(form.get("driver_id") || "").trim();
  const active = String(form.get("is_active") || "") === "true";
  const reason = String(form.get("reason") || "").trim().slice(0, 1000);
  if (!/^[0-9a-f-]{36}$/i.test(driverId)) redirect("/admin/drivers?error=driver");
  const { error } = await db.rpc("set_driver_account_active", { p_driver_id: driverId, p_is_active: active, p_reason: reason || null });
  if (error) redirect(`/admin/drivers/${driverId}?error=status`);
  revalidatePath("/admin/drivers"); revalidatePath(`/admin/drivers/${driverId}`); revalidatePath("/merchant/drivers");
  redirect(`/admin/drivers/${driverId}?status_updated=1`);
}

export async function setDriverEarning(form: FormData) {
  const { db } = await requireAdminPermission("drivers.manage", "/admin/drivers");
  const orderId = String(form.get("order_id") || "").trim();
  const amount = Number(form.get("amount"));
  const status = String(form.get("earning_status") || "pending");
  const note = String(form.get("admin_note") || "").trim().slice(0, 1000);
  if (!/^[0-9a-f-]{36}$/i.test(orderId) || !Number.isFinite(amount) || amount < 0 || amount > 100000000 || !["pending", "paid"].includes(status)) redirect("/admin/drivers?error=earning");
  const { error } = await db.rpc("set_driver_earning", { p_order_id: orderId, p_amount: amount, p_status: status, p_note: note || null });
  if (error) redirect(`/admin/drivers?error=earning`);
  revalidatePath("/admin/drivers"); revalidatePath("/driver/earnings");
  redirect("/admin/drivers?earning_saved=1");
}

export async function setDriverPresence(form: FormData) {
  const { db } = await requireDriver("/driver");
  const available = String(form.get("available") || "") === "true";
  const latitude = Number(form.get("latitude"));
  const longitude = Number(form.get("longitude"));
  if (available && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180)) redirect("/driver?location=required");
  const { error } = await db.rpc("set_driver_presence", { p_available: available, p_latitude: available ? latitude : null, p_longitude: available ? longitude : null });
  if (error) redirect("/driver?presence=error");
  revalidatePath("/driver"); revalidatePath("/merchant/drivers"); revalidatePath("/admin/drivers");
}

export async function transitionDriverOrder(form: FormData) {
  const { db } = await requireDriver("/driver");
  const orderId = String(form.get("order_id") || "").trim();
  const status = String(form.get("status") || "");
  if (!/^[0-9a-f-]{36}$/i.test(orderId) || !["out_for_delivery", "delivered"].includes(status)) redirect("/driver?order_error=1");
  const stage = status === "out_for_delivery" ? "picked_up" : "delivered";
  const { error } = await db.rpc("record_driver_delivery_stage", { p_order_id: orderId, p_stage: stage });
  if (error) redirect(`/driver/orders/${orderId}?error=status`);
  revalidatePath("/driver"); revalidatePath(`/driver/orders/${orderId}`); revalidatePath(`/orders/${orderId}`); revalidatePath("/admin/drivers");
  redirect(`/driver/orders/${orderId}?updated=1`);
}

export async function recordDriverDeliveryStage(form: FormData) {
  const { db } = await requireDriver("/driver");
  const orderId = String(form.get("order_id") || "").trim();
  const stage = String(form.get("stage") || "");
  if (!/^[0-9a-f-]{36}$/i.test(orderId) || !["arrived_store", "picked_up", "arrived_customer", "delivered"].includes(stage)) {
    redirect("/driver?order_error=1");
  }
  const { error } = await db.rpc("record_driver_delivery_stage", { p_order_id: orderId, p_stage: stage });
  if (error) redirect(`/driver/orders/${orderId}?error=stage`);
  revalidatePath("/driver"); revalidatePath(`/driver/orders/${orderId}`); revalidatePath(`/orders/${orderId}`); revalidatePath("/admin/drivers");
  redirect(`/driver/orders/${orderId}?updated=1`);
}

export async function saveDriverDeliveryProof(orderId: string, storagePath: string): Promise<{ ok: boolean; message: string }> {
  const { db, user } = await requireDriver("/driver");
  if (!/^[0-9a-f-]{36}$/i.test(orderId)
      || !new RegExp(`^${orderId}/${user.id}/[0-9a-f-]{36}[.](jpg|png|webp)$`, "i").test(storagePath)) {
    return { ok: false, message: "مسار صورة الإثبات غير صالح." };
  }
  const { error } = await db.rpc("set_driver_delivery_proof", { p_order_id: orderId, p_storage_path: storagePath });
  if (error) {
    console.error("Could not save driver delivery proof", { code: error.code });
    return { ok: false, message: "تعذر حفظ إثبات التسليم لهذا الطلب. أعد المحاولة أو تواصل مع الدعم." };
  }
  revalidatePath(`/driver/orders/${orderId}`); revalidatePath(`/orders/${orderId}`); revalidatePath("/admin/drivers");
  return { ok: true, message: "تم حفظ إثبات التسليم بأمان." };
}

export async function setMerchantDeliveryDriverMode(form: FormData) {
  const { db, vendor } = await requireMerchant("/merchant/drivers");
  const mode = String(form.get("delivery_driver_mode") || "");
  if (!["platform", "store"].includes(mode)) redirect("/merchant/drivers?error=mode");
  const { error } = await db.rpc("set_vendor_delivery_driver_mode", { p_vendor_id: vendor.id, p_mode: mode });
  if (error) redirect(`/merchant/drivers?error=${error.code === "42501" ? "mode_disabled" : "mode"}`);
  revalidatePath("/merchant/drivers"); revalidatePath("/merchant/orders");
  redirect("/merchant/drivers?mode_updated=1");
}

export async function saveMerchantStoreDriver(form: FormData) {
  const { db, vendor } = await requireMerchant("/merchant/drivers");
  const driverId = String(form.get("store_driver_id") || "").trim();
  const fullName = String(form.get("full_name") || "").trim();
  const phone = String(form.get("phone") || "").trim();
  const vehicleType = String(form.get("vehicle_type") || "");
  const vehicleModel = String(form.get("vehicle_model") || "").trim();
  const plateNumber = String(form.get("plate_number") || "").trim();
  if ((driverId && !/^[0-9a-f-]{36}$/i.test(driverId)) || fullName.length < 2 || phone.replace(/\D/g, "").length < 7
    || !["motorcycle", "car", "van", "bicycle", "other"].includes(vehicleType) || !vehicleModel || !plateNumber) {
    redirect("/merchant/drivers?error=driver_fields");
  }
  const { error } = await db.rpc("save_vendor_store_driver", {
    p_vendor_id: vendor.id, p_full_name: fullName, p_phone: phone, p_vehicle_type: vehicleType,
    p_vehicle_model: vehicleModel, p_plate_number: plateNumber, p_store_driver_id: driverId || null,
  });
  if (error) redirect("/merchant/drivers?error=driver_save");
  revalidatePath("/merchant/drivers");
  redirect("/merchant/drivers?driver_saved=1");
}

export async function setMerchantStoreDriverActive(form: FormData) {
  const { db, vendor } = await requireMerchant("/merchant/drivers");
  const driverId = String(form.get("store_driver_id") || "").trim();
  const isActive = String(form.get("is_active") || "") === "true";
  if (!/^[0-9a-f-]{36}$/i.test(driverId)) redirect("/merchant/drivers?error=driver");
  const { error } = await db.rpc("set_vendor_store_driver_active", {
    p_vendor_id: vendor.id, p_store_driver_id: driverId, p_is_active: isActive,
  });
  if (error) redirect(`/merchant/drivers?error=${error.code === "23514" ? "driver_busy" : "driver"}`);
  revalidatePath("/merchant/drivers");
  redirect("/merchant/drivers?driver_saved=1");
}

export async function assignMerchantStoreDriver(form: FormData) {
  const { db } = await requireMerchant("/merchant/drivers");
  const orderId = String(form.get("order_id") || "").trim();
  const driverId = String(form.get("driver_id") || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(orderId) || !/^[0-9a-f-]{36}$/i.test(driverId)) redirect("/merchant/drivers?error=driver");
  const { error } = await db.rpc("assign_store_driver_to_order", { p_order_id: orderId, p_store_driver_id: driverId });
  if (error) redirect(`/merchant/drivers?error=${error.code === "23505" ? "driver_busy" : "driver"}`);
  revalidatePath("/merchant/drivers"); revalidatePath("/merchant/orders"); revalidatePath(`/merchant/orders/${orderId}`); revalidatePath(`/orders/${orderId}`);
  redirect(`/merchant/orders/${orderId}?driver_updated=1`);
}

export async function respondToPlatformDriverOffer(form: FormData) {
  const { db } = await requireDriver("/driver/offers");
  const offerId = String(form.get("offer_id") || "").trim();
  const decision = String(form.get("decision") || "");
  if (!/^[0-9a-f-]{36}$/i.test(offerId) || !["accept", "decline"].includes(decision)) redirect("/driver/offers?error=offer");
  const { data: orderId, error } = await db.rpc("respond_to_platform_driver_offer", { p_offer_id: offerId, p_decision: decision });
  if (error) redirect(`/driver/offers?error=${error.code === "P0002" ? "expired" : "response"}`);
  revalidatePath("/driver/offers"); revalidatePath("/driver"); revalidatePath("/driver/orders");
  if (decision === "accept" && orderId) {
    revalidatePath(`/driver/orders/${orderId}`); revalidatePath(`/orders/${orderId}`);
    redirect(`/driver/orders/${orderId}?assigned=1`);
  }
  if (decision === "decline") redirect("/driver/offers?declined=1");
  redirect("/driver/offers?expired=1");
}

export async function rateDriverForOrder(form: FormData) {
  const { db } = await requireUser("/orders");
  const orderId = String(form.get("order_id") || "").trim();
  const rating = Number(form.get("rating"));
  const comment = String(form.get("comment") || "").trim().slice(0, 1000);
  if (!/^[0-9a-f-]{36}$/i.test(orderId) || !Number.isInteger(rating) || rating < 1 || rating > 5) redirect("/orders?error=rating");
  const { error } = await db.rpc("rate_driver_for_order", { p_order_id: orderId, p_rating: rating, p_comment: comment || null });
  if (error) redirect(`/orders/${orderId}?rating_error=1`);
  revalidatePath(`/orders/${orderId}`); revalidatePath("/admin/drivers");
  redirect(`/orders/${orderId}?rated=1`);
}

export async function updateDriverProfile(form: FormData) {
  const { db } = await requireUser("/driver/profile");
  const phone = String(form.get("phone") || "").trim();
  const governorate = String(form.get("governorate") || "").trim();
  const district = String(form.get("district") || "").trim();
  const homeAddress = String(form.get("home_address") || "").trim();
  const vehicleType = String(form.get("vehicle_type") || "");
  const vehicleModel = String(form.get("vehicle_model") || "").trim();
  const plateNumber = String(form.get("plate_number") || "").trim();
  const workAreas = String(form.get("work_areas") || "").split(/[\n,،]/).map((value) => value.trim()).filter(Boolean).slice(0, 20);
  const { error } = await db.rpc("update_driver_profile", { p_phone: phone, p_governorate: governorate, p_district: district, p_home_address: homeAddress, p_vehicle_type: vehicleType, p_vehicle_model: vehicleModel, p_plate_number: plateNumber, p_work_areas: workAreas });
  if (error) redirect("/driver/profile?error=save");
  revalidatePath("/driver/profile"); revalidatePath("/admin/drivers"); revalidatePath("/merchant/drivers");
  redirect("/driver/profile?saved=1");
}

export async function adminUpdateDriverProfile(form: FormData) {
  const { db } = await requireAdminPermission("drivers.manage", "/admin/drivers");
  const driverId = String(form.get("driver_id") || "").trim();
  const phone = String(form.get("phone") || "").trim();
  const governorate = String(form.get("governorate") || "").trim();
  const district = String(form.get("district") || "").trim();
  const homeAddress = String(form.get("home_address") || "").trim();
  const vehicleType = String(form.get("vehicle_type") || "");
  const vehicleModel = String(form.get("vehicle_model") || "").trim();
  const plateNumber = String(form.get("plate_number") || "").trim();
  const workAreas = String(form.get("work_areas") || "").split(/[\n,،]/).map((value) => value.trim()).filter(Boolean).slice(0, 20);
  if (!/^[0-9a-f-]{36}$/i.test(driverId)) redirect("/admin/drivers?error=driver");
  const { error } = await db.rpc("admin_update_driver_profile", { p_driver_id: driverId, p_phone: phone, p_governorate: governorate, p_district: district, p_home_address: homeAddress, p_vehicle_type: vehicleType, p_vehicle_model: vehicleModel, p_plate_number: plateNumber, p_work_areas: workAreas });
  if (error) redirect(`/admin/drivers/${driverId}?error=edit`);
  revalidatePath("/admin/drivers"); revalidatePath(`/admin/drivers/${driverId}`); revalidatePath("/merchant/drivers"); revalidatePath("/driver/profile");
  redirect(`/admin/drivers/${driverId}?edited=1`);
}

export async function deleteAdminOrder(form: FormData): Promise<void> {
  const { db } = await requireSuperAdmin("/admin/orders");
  const id = String(form.get("order_id") || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/orders?delete_error=failed");

  const { data, error } = await db.rpc("admin_delete_order", { p_order_id: id });
  if (error) {
    console.error("[admin/delete-order] RPC failed", { code: error.code, message: error.message });
    redirect("/admin/orders?delete_error=failed");
  }
  const status = typeof data === "object" && data !== null && "status" in data
    ? data.status
    : null;
  if (status !== "deleted") {
    redirect(`/admin/orders?delete_error=${status === "financial" || status === "linked" ? "linked" : status === "missing" ? "missing" : "failed"}`);
  }
  const changed = typeof data === "object" && data !== null && "changed" in data
    ? data.changed === true
    : true;
  updateTag("storefront-best-selling");

  revalidatePath("/admin/orders");
  revalidatePath("/admin/payments");
  revalidatePath("/admin/finances");
  revalidatePath("/admin/reports");
  revalidatePath("/admin/stores");
  revalidatePath("/admin/settlements");
  revalidatePath("/admin");
  revalidatePath("/merchant/orders");
  revalidatePath("/account/orders");
  redirect(changed ? "/admin/orders?deleted=1" : "/admin/orders?already_deleted=1");
}

export async function bulkDeleteAdminOrders(form: FormData): Promise<void> {
  const { db } = await requireSuperAdmin("/admin/orders");
  const deleteAll = String(form.get("delete_all") || "") === "true";
  const ids = form.getAll("order_id").map((value) => String(value).trim());
  if ((!deleteAll && (!ids.length || ids.length > 500 || ids.some((id) => !/^[0-9a-f-]{36}$/i.test(id)))) ||
      (deleteAll && ids.length > 0)) {
    redirect("/admin/orders?delete_error=failed");
  }

  const { data, error } = await db.rpc("admin_bulk_delete_orders", {
    p_order_ids: deleteAll ? null : ids,
    p_delete_all: deleteAll,
  });
  if (error) {
    console.error("[admin/bulk-delete-orders] RPC failed", { code: error.code, message: error.message });
    redirect("/admin/orders?delete_error=failed");
  }
  const result = data as { deleted_count?: number; protected_count?: number; already_deleted_count?: number; missing_count?: number } | null;
  if (!result) redirect("/admin/orders?delete_error=failed");
  updateTag("storefront-best-selling");

  revalidatePath("/admin/orders");
  revalidatePath("/admin/finances");
  revalidatePath("/admin/payments");
  revalidatePath("/admin/reports");
  revalidatePath("/admin/stores");
  revalidatePath("/admin/settlements");
  revalidatePath("/admin");
  revalidatePath("/merchant/orders");
  revalidatePath("/account/orders");
  const deleted = Math.max(0, Math.trunc(Number(result.deleted_count) || 0));
  const protectedCount = Math.max(0, Math.trunc(Number(result.protected_count) || 0));
  const alreadyDeleted = Math.max(0, Math.trunc(Number(result.already_deleted_count) || 0));
  const missing = Math.max(0, Math.trunc(Number(result.missing_count) || 0));
  redirect(`/admin/orders?bulk_deleted=${deleted}&bulk_protected=${protectedCount}&bulk_already_deleted=${alreadyDeleted}&bulk_missing=${missing}`);
}

export async function bulkDeleteAdminPayments(form: FormData): Promise<void> {
  const { db } = await requireSuperAdmin("/admin/payments");
  const deleteAll = String(form.get("delete_all") || "") === "true";
  const ids = form.getAll("payment_id").map((value) => String(value).trim());
  if ((!deleteAll && (!ids.length || ids.length > 500 || ids.some((id) => !/^[0-9a-f-]{36}$/i.test(id)))) ||
      (deleteAll && ids.length > 0)) {
    redirect("/admin/payments?error=delete");
  }

  const { data, error } = await db.rpc("admin_bulk_delete_payments", {
    p_payment_ids: deleteAll ? null : ids,
    p_delete_all: deleteAll,
  });
  if (error) {
    console.error("[admin/bulk-delete-payments] RPC failed", { code: error.code, message: error.message });
    redirect("/admin/payments?error=delete");
  }
  const result = data as { deleted_payment_count?: number; protected_count?: number; already_deleted_count?: number; missing_count?: number } | null;
  if (!result) redirect("/admin/payments?error=delete");

  revalidatePath("/admin/payments");
  revalidatePath("/admin/orders");
  revalidatePath("/admin/finances");
  revalidatePath("/admin/reports");
  revalidatePath("/admin/stores");
  revalidatePath("/admin/settlements");
  revalidatePath("/admin");
  revalidatePath("/merchant/orders");
  revalidatePath("/account/orders");
  const deleted = Math.max(0, Math.trunc(Number(result.deleted_payment_count) || 0));
  const protectedCount = Math.max(0, Math.trunc(Number(result.protected_count) || 0));
  const alreadyDeleted = Math.max(0, Math.trunc(Number(result.already_deleted_count) || 0));
  const missing = Math.max(0, Math.trunc(Number(result.missing_count) || 0));
  redirect(`/admin/payments?bulk_deleted=${deleted}&bulk_protected=${protectedCount}&bulk_already_deleted=${alreadyDeleted}&bulk_missing=${missing}`);
}

export async function reviewPayment(form: FormData) {
  const { db } = await requireAdminPermission("payments.manage", "/admin");
  const id = String(form.get("payment_id") || "").trim();
  const status = String(form.get("payment_status") || "");
  const reason = String(form.get("reason") || "").trim().slice(0, 500);
  const collectionParty = String(form.get("collection_party") || "");
  const collectionReference = String(form.get("collection_reference") || "").trim().slice(0, 160);
  if (!/^[0-9a-f-]{36}$/i.test(id) || !["paid", "failed"].includes(status) || (status === "failed" && !reason)) {
    redirect("/admin/payments?error=review");
  }
  const { error } = await db.rpc("review_payment", {
    p_payment_id: id,
    p_status: status,
    p_reason: reason || null,
    p_collection_party: collectionParty || null,
    p_collection_reference: collectionReference || null,
  });
  if (!error) { revalidatePath("/admin/payments"); revalidatePath("/admin/finances"); revalidatePath("/admin/settlements"); revalidatePath("/admin"); revalidatePath("/account/orders"); }
  else redirect("/admin/payments?error=review");
}

export async function reviewPaymentRefund(form: FormData) {
  const { db } = await requireSuperAdmin("/admin/payments");
  const paymentId = String(form.get("payment_id") || "").trim();
  const reason = String(form.get("reason") || "").trim().slice(0, 500);
  const reference = String(form.get("refund_reference") || "").trim().slice(0, 160);
  const refundParty = String(form.get("refund_party") || "");
  if (!paymentId || !reason || !reference || !["merchant", "admin"].includes(refundParty)) redirect("/admin/payments?error=refund");
  const { error } = await db.rpc("review_payment_refund", {
    p_payment_id: paymentId, p_reason: reason, p_refund_reference: reference, p_refund_party: refundParty,
  });
  if (error) redirect("/admin/payments?error=refund");
  revalidatePath("/admin/payments");
  revalidatePath("/admin/orders");
  revalidatePath("/merchant/orders");
  revalidatePath("/account/orders");
}

export async function sendAdminNotification(form: FormData) {
  const { db } = await requireAdminPermission("notifications.manage", "/admin");
  const title = String(form.get("title") || "").trim().slice(0, 120);
  const body = String(form.get("body") || "").trim().slice(0, 1000);
  const audience = String(form.get("audience") || "");
  const recipientId = String(form.get("user_id") || "").trim();
    if (!title || !body || !["user", "customers"].includes(audience)) return;
  const { data: sentCount, error } = await db.rpc("send_admin_notification", { p_audience: audience, p_user_id: recipientId || null, p_title: title, p_body: body });
  if (error) redirect("/admin/notifications?error=send");
  revalidatePath("/admin/notifications"); revalidatePath("/account/notifications");
  redirect(`/admin/notifications?sent=${Number(sentCount) || 0}`);
}

export async function createNotificationCampaign(form: FormData) {
  const { db } = await requireAdminPermission("notifications.manage", "/admin");
  const title = String(form.get("title") || "").trim().slice(0, 120);
  const body = String(form.get("body") || "").trim().slice(0, 1000);
  const imageUrl = String(form.get("image_url") || "").trim().slice(0, 2048) || null;
  const href = String(form.get("href") || "/store").trim().slice(0, 512);
  const startsRaw = String(form.get("starts_at") || "").trim();
  const endsRaw = String(form.get("ends_at") || "").trim();
  const startsAt = startsRaw ? new Date(startsRaw) : new Date();
  const endsAt = endsRaw ? new Date(endsRaw) : new Date(startsAt.getTime() + 30 * 24 * 60 * 60 * 1000);
  if (!title || !body || Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt || (imageUrl && !isProjectStorageUrl(imageUrl)) || !href.startsWith("/") || href.startsWith("//") || href.startsWith("/\\")) redirect("/admin/notifications?error=campaign");
  const { data, error } = await db.rpc("create_notification_campaign", {
    p_title: title,
    p_body: body,
    p_image_url: imageUrl,
    p_href: href,
    p_starts_at: startsAt.toISOString(),
    p_ends_at: endsAt.toISOString(),
  });
  const campaign = Array.isArray(data) ? data[0] : data;
  if (error || !campaign?.campaign_id) redirect("/admin/notifications?error=campaign");
  revalidatePath("/admin/notifications");
  redirect(`/admin/notifications?campaign=${campaign.campaign_id}&status=${campaign.status}&sent=${campaign.recipient_count}`);
}

export async function saveShippingZone(form: FormData) {
  const { db, user } = await requireAdminPermission("shipping.manage", "/admin");
  const id = String(form.get("zone_id") || "").trim();
  const vendorId = String(form.get("vendor_id") || "").trim() || null;
  const name = String(form.get("name") || "").trim().slice(0, 120);
  const fee = Number(form.get("fee"));
  const minOrder = Number(form.get("min_order_amount") || 0);
  const freeMinimumRaw = String(form.get("free_shipping_minimum") || "").trim();
  const freeMinimum = freeMinimumRaw ? Number(freeMinimumRaw) : null;
  const etaMinRaw = String(form.get("eta_days_min") || "").trim();
  const etaMaxRaw = String(form.get("eta_days_max") || "").trim();
  const etaMin = etaMinRaw ? Math.trunc(Number(etaMinRaw)) : null;
  const etaMax = etaMaxRaw ? Math.trunc(Number(etaMaxRaw)) : null;
  const maxOrdersRaw = String(form.get("max_orders_per_day") || "").trim();
  const maxOrdersNumber = maxOrdersRaw ? Number(maxOrdersRaw) : 0;
  const maxOrders = maxOrdersNumber > 0 ? Math.trunc(maxOrdersNumber) : null;
  const active = form.has("is_active");
  if (!name || !Number.isFinite(fee) || fee < 0 || !Number.isFinite(minOrder) || minOrder < 0 || (freeMinimum !== null && (!Number.isFinite(freeMinimum) || freeMinimum < 0)) || (etaMinRaw && !Number.isInteger(Number(etaMinRaw))) || (etaMin !== null && etaMin < 0) || (etaMaxRaw && !Number.isInteger(Number(etaMaxRaw))) || (etaMax !== null && etaMax < (etaMin ?? 0)) || (maxOrdersRaw && (!Number.isInteger(maxOrdersNumber) || maxOrdersNumber < 0))) redirect("/admin/shipping?error=invalid");
  const values = { vendor_id: vendorId, name, fee, min_order_amount: minOrder, free_shipping_minimum: freeMinimum, eta_days_min: etaMin, eta_days_max: etaMax, max_orders_per_day: maxOrders, is_active: active, polygon: { city: name } };
  const result = id ? await db.from("delivery_zones").update(values).eq("id", id).select("id").maybeSingle() : await db.from("delivery_zones").insert(values).select("id").maybeSingle();
  if (result.error || !result.data) redirect("/admin/shipping?error=save");
  await db.from("audit_logs").insert({ actor_id: user.id, action: id ? "shipping_zone_updated" : "shipping_zone_created", entity_type: "delivery_zone", entity_id: result.data.id, metadata: { name, vendor_id: vendorId } });
  revalidatePath("/admin/shipping");
  redirect("/admin/shipping?saved=1");
}

export async function deleteShippingZone(form: FormData) {
  const { db, user } = await requireAdminPermission("shipping.manage", "/admin");
  const id = String(form.get("zone_id") || "").trim();
  if (!id) return;
  const { error } = await db.from("delivery_zones").delete().eq("id", id);
  if (error) redirect("/admin/shipping?error=delete");
  await db.from("audit_logs").insert({ actor_id: user.id, action: "shipping_zone_deleted", entity_type: "delivery_zone", metadata: { zone_id: id } });
  revalidatePath("/admin/shipping");
  redirect("/admin/shipping?deleted=1");
}

export async function createAdminCoupon(form: FormData) {
  const { db, user } = await requireAdminPermission("marketing.manage", "/admin");
  const code = String(form.get("code") || "").trim().toUpperCase().slice(0, 40);
  const vendorId = String(form.get("vendor_id") || "").trim();
  const categoryId = String(form.get("category_id") || "").trim() || null;
  const productId = String(form.get("product_id") || "").trim() || null;
  const discountType = String(form.get("discount_type") || "");
  const value = Number(form.get("discount_value"));
  const minimum = Number(form.get("min_order_amount") || 0);
  const maximumRaw = String(form.get("max_discount_amount") || "").trim();
  const usageRaw = String(form.get("usage_limit") || "").trim();
  const perCustomerRaw = String(form.get("per_customer_limit") || "").trim();
  const startsAtRaw = String(form.get("starts_at") || "").trim();
  const endsAtRaw = String(form.get("ends_at") || "").trim();
  const startsAt = startsAtRaw ? new Date(startsAtRaw) : new Date();
  const endsAt = endsAtRaw ? new Date(endsAtRaw) : null;
  const maximum = maximumRaw ? Number(maximumRaw) : null;
  const usage = usageRaw ? Number(usageRaw) : null;
  const perCustomer = perCustomerRaw ? Number(perCustomerRaw) : null;
  if (!/^[A-Z0-9_-]{3,40}$/.test(code) || !vendorId || (categoryId && productId) || !["percentage", "fixed"].includes(discountType) || !Number.isFinite(value) || value <= 0 || (discountType === "percentage" && value > 100) || !Number.isFinite(minimum) || minimum < 0 || (maximum !== null && (!Number.isFinite(maximum) || maximum <= 0)) || (usage !== null && (!Number.isInteger(usage) || usage < 1)) || (perCustomer !== null && (!Number.isInteger(perCustomer) || perCustomer < 1)) || Number.isNaN(startsAt.getTime()) || (endsAt && (Number.isNaN(endsAt.getTime()) || endsAt <= startsAt))) redirect("/admin/coupons?error=invalid");
  const { data: vendor } = await db.from("vendors").select("id").eq("id", vendorId).eq("status", "approved").maybeSingle();
  if (!vendor) redirect("/admin/coupons?error=store");
  const [{ data: category }, { data: product }] = await Promise.all([
    categoryId ? db.from("vendor_categories").select("category_id").eq("vendor_id", vendorId).eq("category_id", categoryId).maybeSingle() : Promise.resolve({ data: true }),
    productId ? db.from("products").select("id").eq("vendor_id", vendorId).eq("id", productId).maybeSingle() : Promise.resolve({ data: true }),
  ]);
  if (!category || !product) redirect("/admin/coupons?error=scope");
  const { data, error } = await db.from("coupons").insert({ code, vendor_id: vendorId, category_id: categoryId, product_id: productId, discount_type: discountType, discount_value: value, min_order_amount: minimum, max_discount_amount: maximum, starts_at: startsAt.toISOString(), ends_at: endsAt?.toISOString() ?? null, usage_limit: usage, per_customer_limit: perCustomer, is_active: true }).select("id").maybeSingle();
  if (error || !data) redirect("/admin/coupons?error=save");
  await db.from("audit_logs").insert({ actor_id: user.id, action: "coupon_created", entity_type: "coupon", entity_id: data.id, metadata: { code, vendor_id: vendorId, discount_type: discountType } });
  revalidatePath("/admin/coupons");
  redirect("/admin/coupons?created=1");
}

export async function setAdminCouponStatus(form: FormData) {
  const { db, user } = await requireAdminPermission("marketing.manage", "/admin");
  const couponId = String(form.get("coupon_id") || "").trim();
  const active = String(form.get("is_active") || "") === "true";
  if (!couponId) redirect("/admin/coupons?error=invalid");
  const { error } = await db.from("coupons").update({ is_active: active }).eq("id", couponId);
  if (error) redirect("/admin/coupons?error=save");
  await db.from("audit_logs").insert({ actor_id: user.id, action: active ? "coupon_activated" : "coupon_deactivated", entity_type: "coupon", entity_id: couponId });
  revalidatePath("/admin/coupons");
}

export async function updateAdminCoupon(form: FormData) {
  const { db, user } = await requireAdminPermission("marketing.manage", "/admin");
  const id = String(form.get("coupon_id") || "").trim();
  const code = String(form.get("code") || "").trim().toUpperCase().slice(0, 40);
  const vendorId = String(form.get("vendor_id") || "").trim();
  const categoryId = String(form.get("category_id") || "").trim() || null;
  const productId = String(form.get("product_id") || "").trim() || null;
  const discountType = String(form.get("discount_type") || "");
  const value = Number(form.get("discount_value"));
  const minimum = Number(form.get("min_order_amount") || 0);
  const maxRaw = String(form.get("max_discount_amount") || "").trim();
  const limitRaw = String(form.get("usage_limit") || "").trim();
  const customerLimitRaw = String(form.get("per_customer_limit") || "").trim();
  const startsAt = new Date(String(form.get("starts_at") || ""));
  const endsRaw = String(form.get("ends_at") || "").trim();
  const endsAt = endsRaw ? new Date(endsRaw) : null;
  const maxDiscount = maxRaw ? Number(maxRaw) : null;
  const usageLimit = limitRaw ? Number(limitRaw) : null;
  const customerLimit = customerLimitRaw ? Number(customerLimitRaw) : null;
  if (!id || !/^[A-Z0-9_-]{3,40}$/.test(code) || !vendorId || (categoryId && productId) || !["percentage", "fixed"].includes(discountType) || !Number.isFinite(value) || value <= 0 || (discountType === "percentage" && value > 100) || !Number.isFinite(minimum) || minimum < 0 || (maxDiscount !== null && (!Number.isFinite(maxDiscount) || maxDiscount <= 0)) || (usageLimit !== null && (!Number.isInteger(usageLimit) || usageLimit < 1)) || (customerLimit !== null && (!Number.isInteger(customerLimit) || customerLimit < 1)) || Number.isNaN(startsAt.getTime()) || (endsAt && (Number.isNaN(endsAt.getTime()) || endsAt <= startsAt))) redirect("/admin/coupons?error=invalid");
  const [{ data: coupon }, { data: vendor }] = await Promise.all([
    db.from("coupons").select("id,code,used_count,vendor_id,category_id,product_id").eq("id", id).maybeSingle(),
    db.from("vendors").select("id").eq("id", vendorId).eq("status", "approved").maybeSingle(),
  ]);
  if (!coupon || !vendor || (coupon.used_count > 0 && (coupon.code !== code || coupon.vendor_id !== vendorId || coupon.category_id !== categoryId || coupon.product_id !== productId))) redirect("/admin/coupons?error=used");
  const [{ data: category }, { data: product }] = await Promise.all([
    categoryId ? db.from("vendor_categories").select("category_id").eq("vendor_id", vendorId).eq("category_id", categoryId).maybeSingle() : Promise.resolve({ data: true }),
    productId ? db.from("products").select("id").eq("vendor_id", vendorId).eq("id", productId).maybeSingle() : Promise.resolve({ data: true }),
  ]);
  if (!category || !product) redirect("/admin/coupons?error=scope");
  const { error } = await db.from("coupons").update({ code, vendor_id: vendorId, category_id: categoryId, product_id: productId, discount_type: discountType, discount_value: value, min_order_amount: minimum, max_discount_amount: maxDiscount, starts_at: startsAt.toISOString(), ends_at: endsAt?.toISOString() ?? null, usage_limit: usageLimit, per_customer_limit: customerLimit }).eq("id", id);
  if (error) redirect("/admin/coupons?error=save");
  await db.from("audit_logs").insert({ actor_id: user.id, action: "coupon_updated", entity_type: "coupon", entity_id: id, metadata: { code, vendor_id: vendorId, discount_type: discountType } });
  revalidatePath("/admin/coupons");
  redirect("/admin/coupons?saved=1");
}

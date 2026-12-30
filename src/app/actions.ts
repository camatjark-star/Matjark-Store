"use server";
import { refresh, revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isValidCoordinates } from "@/lib/maps/contracts";
import { requireUser } from "@/lib/auth";
import { getSupabaseFetchSnapshot, logServerPerformance, summarizeSupabaseFetches } from "@/lib/performance-diagnostics";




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
  const depositPaymentMethod = String(form.get("global_deposit_payment_method") || "cash");
  const phone = normalizeCustomerPhone(String(form.get("customer_phone") || ""));
  const stagedReceiptPath = String(form.get("staged_receipt_path") || "");
  const idempotencyKey = String(form.get("checkout_idempotency_key") || "").trim().toLowerCase();
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login?next=/checkout");
  if (!addressId) return { status: "error" as const, error: "address" };
  if (!/^[0-9a-f]{32}$/.test(idempotencyKey)) return { status: "error" as const, error: "order" };
  if (!isValidCustomerPhone(phone)) return { status: "error" as const, error: "phone" };
  if (!["cash", "vodafone_cash", "instapay", "global_cod"].includes(paymentMethod)) return { status: "error" as const, error: "payment" };
  if (!["cash", "vodafone_cash", "instapay"].includes(depositPaymentMethod)) return { status: "error" as const, error: "payment" };
  const effectivePaymentMethod = paymentMethod === "global_cod" ? depositPaymentMethod : paymentMethod;
  const { data: globalCartItems, error: globalCartError } = await db
    .from("cart_items")
    .select("id,product:products!inner(catalog_scope),cart:carts!inner(user_id)")
    .eq("cart.user_id", user.id)
    .eq("product.catalog_scope", "global");
  if (globalCartError) {
    console.error("Could not verify global checkout items", { code: globalCartError.code, message: globalCartError.message });
    return { status: "error" as const, error: "order" };
  }
  const hasGlobalItems = Boolean(globalCartItems?.length);
  if (paymentMethod === "global_cod" && !hasGlobalItems) return { status: "error" as const, error: "payment" };
  if (hasGlobalItems) {
    const { data: preview, error: previewError } = await db.rpc("get_global_checkout_payment_preview");
    const internationalShipping = Number(preview?.international_shipping_egp);
    if (previewError || !preview?.has_global_items || preview.international_shipping_egp == null
      || !Number.isFinite(internationalShipping) || internationalShipping < 0) {
      console.error("Global checkout shipping preview unavailable", { code: previewError?.code, message: previewError?.message });
      return { status: "error" as const, error: "global_shipping" };
    }
  }
  if (paymentMethod === "cash" || paymentMethod === "global_cod") {
    const { data: localPolicy, error: localPolicyError } = await db.rpc("local_dropship_get_cart_payment_policy");
    if (localPolicyError) return { status: "error" as const, error: "payment" };
    if (localPolicy?.has_local_dropship_items && !localPolicy.cash_allowed) return { status: "error" as const, error: "local_cod" };
  }
  if (effectivePaymentMethod !== "cash") {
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
  const { data, error } = paymentMethod === "global_cod"
    ? await db.rpc("create_parent_order_with_global_cod_deposit", {
        p_address_id: addressId,
        p_notes: notes || null,
        p_idempotency_key: idempotencyKey,
        p_deposit_payment_method: depositPaymentMethod,
      })
    : await db.rpc("create_parent_order_with_options", {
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
  if (effectivePaymentMethod !== "cash") {
    const { data: childOrders, error: childOrdersError } = await db
      .from("orders")
      .select("id,fulfillment_type,payments:payments!payments_order_id_fkey(id,method,status)")
      .eq("parent_order_id", data[0].parent_order_id)
      .eq("customer_id", user.id);
    if (childOrdersError || !childOrders?.length) {
      console.error("Could not resolve checkout receipt orders", { code: childOrdersError?.code, message: childOrdersError?.message });
      revalidatePath("/cart");
      revalidatePath("/account/orders");
      revalidatePath("/account/profile");
      return { status: "receipt_setup_error" as const, orderNumber, paymentMethod: effectivePaymentMethod };
    }

    const relevantOrders = paymentMethod === "global_cod"
      ? childOrders.filter((order) => order.fulfillment_type === "global")
      : childOrders;
    const paymentsByOrder = new Map(relevantOrders.flatMap((order) =>
      (order.payments ?? [])
        .filter((payment) => payment.method === effectivePaymentMethod && ["pending", "failed"].includes(payment.status))
        .map((payment) => [order.id, payment.id] as const),
    ));
    if (!relevantOrders.length || relevantOrders.some((order) => !paymentsByOrder.has(order.id))) {
      console.error("Could not resolve checkout receipt payments", { parentOrderId: data[0].parent_order_id });
      revalidatePath("/cart");
      revalidatePath("/account/orders");
      revalidatePath("/account/profile");
      return { status: "receipt_setup_error" as const, orderNumber, paymentMethod: effectivePaymentMethod };
    }

    revalidatePath("/cart");
    revalidatePath("/account/orders");
    revalidatePath("/account/profile");
    return {
      status: "created" as const,
      orderNumber,
      paymentMethod: effectivePaymentMethod,
      receiptTargets: relevantOrders.map((order) => ({ orderId: order.id, paymentId: paymentsByOrder.get(order.id)! })),
    };
  }

  revalidatePath("/cart");
  revalidatePath("/account/orders");
  revalidatePath("/account/profile");
  return { status: "created" as const, orderNumber, paymentMethod: effectivePaymentMethod, receiptTargets: [] };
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





export async function markNotificationRead(form: FormData) { const {db,user}=await requireUser();const id=String(form.get("notification_id")||"");if(!id)return;await db.from("notifications").update({is_read:true}).eq("id",id).eq("user_id",user.id);revalidatePath("/account/notifications");revalidatePath("/store"); }

export async function markAllNotificationsRead() { const { db, user } = await requireUser(); await db.from("notifications").update({ is_read: true }).eq("user_id", user.id).eq("is_archived", false).eq("is_read", false); revalidatePath("/account/notifications"); revalidatePath("/store"); }

export async function archiveNotification(form: FormData) { const { db, user } = await requireUser(); const id = String(form.get("notification_id") || "").trim(); if (!id) return; await db.from("notifications").update({ is_archived: true }).eq("id", id).eq("user_id", user.id); revalidatePath("/account/notifications"); revalidatePath("/store"); }

export async function rateDriverForOrder(form: FormData) {
  const { db } = await requireUser("/orders");
  const orderId = String(form.get("order_id") || "").trim();
  const rating = Number(form.get("rating"));
  const comment = String(form.get("comment") || "").trim().slice(0, 1000);
  if (!/^[0-9a-f-]{36}$/i.test(orderId) || !Number.isInteger(rating) || rating < 1 || rating > 5) redirect("/orders?error=rating");
  const { error } = await db.rpc("rate_driver_for_order", { p_order_id: orderId, p_rating: rating, p_comment: comment || null });
  if (error) redirect(`/orders/${orderId}?rating_error=1`);
  revalidatePath(`/orders/${orderId}`);
  redirect(`/orders/${orderId}?rated=1`);
}

export async function saveNotificationPreferences(form: FormData) {
  const { db, user } = await requireUser();
  const allowedCategories = ["marketing_offers", "order_updates", "payment_updates", "support_updates", "important", "used_market_updates"];
  const consent = form.get("marketing_consent") === "on";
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
  redirect("/account/notifications?saved=1");
}








"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Product } from "@/lib/marketplace";
import { formatPrice, localized } from "@/lib/marketplace";
import { canPurchaseProduct } from "@/lib/inventory";
import { vendorAcceptsOrders } from "@/lib/storefront-visibility";
import { getEffectiveOptionPrice, hasPurchasablePriceOption, requiresPriceSelection } from "@/lib/product-price-options";
import { createClient } from "@/lib/supabase/browser";
import { isInvalidRefreshTokenError } from "@/lib/supabase/auth-errors";
import { getSafeErrorDetails } from "@/lib/safe-error-details";

export function ProductPurchase({ product }: { product: Product }) {
  const router = useRouter();
  const [selectedVariantId, setSelectedVariantId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const addRequestInFlight = useRef(false);
  const vendor = Array.isArray(product.vendor) ? product.vendor[0] : product.vendor;
  const variants = (product.variants ?? []).filter((variant) => variant.is_available)
    .sort((left, right) => left.sort_order - right.sort_order);
  const requiresSelection = requiresPriceSelection(variants.length);
  const showVariantChoices = product.catalog_scope === "global" ? variants.length > 0 : requiresSelection;
  const selectedVariant = variants.find((variant) => variant.id === selectedVariantId)
    ?? (variants.length === 1 ? variants[0] : undefined);
  const available = canPurchaseProduct(vendor?.inventory_mode ?? "tracked", true, product.in_stock)
    && hasPurchasablePriceOption(product.variants);
  const canOrder = product.catalog_scope === "global" || vendorAcceptsOrders(vendor?.status, vendor?.is_open);
  const selectedPrice = selectedVariant
    ? getEffectiveOptionPrice(Number(product.price), product.discount_price === null ? null : Number(product.discount_price), Number(selectedVariant.price_delta))
    : Number(product.discount_price && product.discount_price < product.price ? product.discount_price : product.price);
  const minimumPrice = variants.length
    ? Math.min(...variants.map((variant) => getEffectiveOptionPrice(Number(product.price), product.discount_price === null ? null : Number(product.discount_price), Number(variant.price_delta))))
    : selectedPrice;

  async function addToCart() {
    if (addRequestInFlight.current) return;
    if (requiresSelection && !selectedVariantId) {
      setMessage("اختر خيار السعر أولاً.");
      return;
    }
    if (!available || !canOrder) return;
    addRequestInFlight.current = true;
    setBusy(true);
    setMessage("");
    const href = product.catalog_scope === "global"
      ? `/global-products/${encodeURIComponent(product.slug || product.id)}`
      : `/products/${encodeURIComponent(product.slug || product.id)}`;
    try {
      const db = createClient();
      const { data: { session }, error: sessionError } = await db.auth.getSession();
      if (sessionError) throw sessionError;
      if (!session) {
        router.replace(`/login?next=${encodeURIComponent(href)}`);
        return;
      }
      if (product.catalog_scope === "global") {
        const { error } = await db.rpc("add_global_product_to_cart", {
          p_product_id: product.id,
          p_variant_id: selectedVariant?.id ?? null,
          p_quantity: 1,
        });
        if (error) throw error;
        window.dispatchEvent(new Event("matjark:cart-updated"));
        setMessage("أضيف المنتج العالمي إلى السلة.");
        return;
      }
      if (!product.vendor_id) throw new Error("product_store_unavailable");
      const { data: cart, error: cartError } = await db.from("carts")
        .upsert({ user_id: session.user.id, vendor_id: product.vendor_id }, { onConflict: "user_id,vendor_id" })
        .select("id").single();
      if (cartError || !cart) throw cartError ?? new Error("cart_unavailable");
      const { error } = await db.from("cart_items").insert({
        cart_id: cart.id,
        product_id: product.id,
        variant_id: selectedVariant?.id ?? null,
        quantity: 1,
        unit_price: 0,
      });
      if (error) throw error;
      window.dispatchEvent(new Event("matjark:cart-updated"));
      setMessage("أضيف الخيار المحدد إلى السلة.");
    } catch (error) {
      if (isInvalidRefreshTokenError(error)) {
        try {
          const { error: clearError } = await createClient().auth.signOut({ scope: "local" });
          if (clearError) console.warn("Could not clear the expired local storefront session.", getSafeErrorDetails(clearError));
        } catch (clearError) {
          console.warn("Could not clear the expired local storefront session.", getSafeErrorDetails(clearError));
        }
        router.replace(`/login?next=${encodeURIComponent(href)}`);
      } else if (error instanceof Error && (error.name === "AuthSessionMissingError" || /Auth session missing/i.test(error.message))) {
        router.replace(`/login?next=${encodeURIComponent(href)}`);
      } else {
        console.error("Could not add product to cart", getSafeErrorDetails(error));
        setMessage("تعذر إضافة المنتج. تحقق من توفره وخيار السعر ثم حاول مجدداً.");
      }
    } finally {
      addRequestInFlight.current = false;
      setBusy(false);
    }
  }

  return <div className="grid gap-3">
    {showVariantChoices ? <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-extrabold">اختر المقاس أو الخيار المناسب</legend>
      {product.catalog_scope === "global" ? <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {variants.map((variant) => {
          const price = getEffectiveOptionPrice(Number(product.price), product.discount_price === null ? null : Number(product.discount_price), Number(variant.price_delta));
          const selected = selectedVariant?.id === variant.id;
          return <label key={variant.id} className="cursor-pointer">
            <input className="peer sr-only" type="radio" name={`price-option-${product.id}`} value={variant.id} checked={selected} onChange={() => { setSelectedVariantId(variant.id); setMessage(""); }} />
            <span className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-center transition peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--brand-orange)] ${selected ? "border-[var(--brand-orange)] bg-orange-50 text-[var(--ink)] shadow-sm" : "border-[var(--line)] bg-white hover:border-[var(--brand-orange)]"}`}>
              <span className="max-w-full break-words text-sm font-black leading-tight">{localized(variant.name)}</span>
              <span className="text-[11px] font-bold text-[var(--muted)]">{formatPrice(price)}</span>
            </span>
          </label>;
        })}
      </div> : variants.map((variant) => {
        const price = getEffectiveOptionPrice(Number(product.price), product.discount_price === null ? null : Number(product.discount_price), Number(variant.price_delta));
        return <label key={variant.id} className={`flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 text-sm ${selectedVariantId === variant.id ? "border-[var(--brand-orange)] bg-orange-50" : "border-[var(--line)]"}`}>
          <span className="flex items-center gap-2 font-bold"><input type="radio" name={`price-option-${product.id}`} value={variant.id} checked={selectedVariantId === variant.id} onChange={() => { setSelectedVariantId(variant.id); setMessage(""); }} />{localized(variant.name)}</span>
          <b>{formatPrice(price)}</b>
        </label>;
      })}
    </fieldset> : null}
    <div className="flex items-baseline gap-2">
      {requiresSelection && !selectedVariantId
        ? <p className="text-sm font-bold text-[var(--muted)]">ابدأ باختيار السعر · يبدأ من {formatPrice(minimumPrice)}</p>
        : <><strong className="text-xl">{formatPrice(selectedPrice)}</strong>{product.discount_price && product.discount_price < product.price && selectedVariant ? <del className="text-sm text-[var(--muted)]">{formatPrice(Number(product.price) + Number(selectedVariant.price_delta))}</del> : null}</>}
    </div>
    {!hasPurchasablePriceOption(product.variants) ? <p className="text-sm text-red-700">لا توجد خيارات متاحة حالياً.</p> : !available ? <p className="text-sm text-red-700">نفد المخزون حالياً.</p> : null}
    {!canOrder ? <p className="text-sm text-[var(--muted)]">المتجر مغلق مؤقتاً عن استقبال الطلبات.</p> : null}
    <button type="button" onClick={() => void addToCart()} disabled={busy || !available || !canOrder || (requiresSelection && !selectedVariantId)} className="min-h-11 rounded-xl bg-[var(--brand-orange)] px-4 py-2 text-sm font-extrabold text-white disabled:opacity-50">
      {busy ? "جارٍ الإضافة..." : requiresSelection ? "أضف الخيار المحدد إلى السلة" : "أضف إلى السلة"}
    </button>
    {message ? <p role="status" className="text-xs text-[var(--muted)]">{message}</p> : null}
  </div>;
}

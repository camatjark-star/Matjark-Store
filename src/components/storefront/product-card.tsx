"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Heart, ShoppingBag } from "lucide-react";
import { useRouter } from "next/navigation";
import type { Product } from "@/lib/marketplace";
import { formatPrice, localized, productImage, productStoreName } from "@/lib/marketplace";
import { createClient } from "@/lib/supabase/browser";
import { WatermarkOverlay } from "@/components/media/watermark-overlay";
import { vendorAcceptsOrders } from "@/lib/storefront-visibility";
import { isCatalogProductAvailable } from "@/lib/inventory";
import { getEffectiveOptionPrice, hasPurchasablePriceOption, requiresPriceSelection } from "@/lib/product-price-options";
import { isInvalidRefreshTokenError } from "@/lib/supabase/auth-errors";
import { getSafeErrorDetails } from "@/lib/safe-error-details";
import { getCartSourceIdentity } from "@/lib/catalog-purchase";

export function ProductCard({ product, isFavorite = false }: { product: Product; isFavorite?: boolean }) {
  const [favorite,setFavorite]=useState(isFavorite);const[busy,setBusy]=useState(false);const[message,setMessage]=useState("");const router=useRouter();const image=productImage(product.images);const href=product.catalog_scope==="global"?`/global-products/${encodeURIComponent(product.slug||product.id)}`:`/products/${encodeURIComponent(product.slug||product.id)}`;const title=localized(product.name);const vendor=Array.isArray(product.vendor)?product.vendor[0]:product.vendor;const localStore=Array.isArray(product.local_store)?product.local_store[0]:product.local_store;const identity=getCartSourceIdentity(product);const canOrder=identity?.kind==="global"||(identity?.kind==="merchant"&&vendorAcceptsOrders(vendor?.status,vendor?.is_open))||(identity?.kind==="platform_local"&&localStore?.status==="active");const variants=(product.variants??[]).filter((variant)=>variant.is_available).sort((a,b)=>a.sort_order-b.sort_order);const hasPurchasableOption=hasPurchasablePriceOption(product.variants);const needsSelection=requiresPriceSelection(variants.length);const inStock=isCatalogProductAvailable({catalogScope:product.catalog_scope==="global"?"global":"local",inventoryMode:vendor?.inventory_mode??"tracked",isAvailable:product.is_available,inStock:product.in_stock,variants:product.variants});
  const shownPrice=variants.length
    ?Math.min(...variants.map((variant)=>getEffectiveOptionPrice(Number(product.price),product.discount_price===null?null:Number(product.discount_price),Number(variant.price_delta))))
    :Number(product.discount_price&&product.discount_price<product.price?product.discount_price:product.price);
  function redirectForExpiredSession(error: unknown) {
    const missingSession = error instanceof Error && (error.name === "AuthSessionMissingError" || /Auth session missing/i.test(error.message));
    if (!missingSession && !isInvalidRefreshTokenError(error)) return false;
    router.replace(`/login?next=${encodeURIComponent(href)}`);
    return true;
  }
  async function toggleFavorite(){setBusy(true);setMessage("");try{const db=createClient();const{data:{user},error:authError}=await db.auth.getUser();if(authError)throw authError;if(!user){router.replace(`/login?next=${encodeURIComponent(href)}`);return;}if(favorite){const{error:deleteError}=await db.from("favorites").delete().eq("user_id",user.id).eq("product_id",product.id);if(deleteError)throw deleteError;setFavorite(false)}else{const{error:insertError}=await db.from("favorites").insert({user_id:user.id,product_id:product.id});if(insertError)throw insertError;setFavorite(true)}}catch(error){if(!redirectForExpiredSession(error)){console.error("Could not update favorite",getSafeErrorDetails(error));setMessage("تعذر تحديث المفضلة الآن.");}}finally{setBusy(false)}}
  async function addToCart(){setBusy(true);setMessage("");try{const db=createClient();const{data:{user},error:authError}=await db.auth.getUser();if(authError)throw authError;if(!user){router.replace(`/login?next=${encodeURIComponent(href)}`);return;}if(!identity)throw new Error("product_source_unavailable");const{error}=await db.rpc("add_catalog_product_to_cart",{p_product_id:product.id,p_variant_id:variants.length===1?variants[0].id:null,p_quantity:1});if(error)throw error;window.dispatchEvent(new Event("matjark:cart-updated"));setMessage(identity.kind==="global"?"أضيف المنتج العالمي إلى السلة.":"أضيف المنتج إلى السلة.")}catch(error){if(!redirectForExpiredSession(error)){console.error("Could not add product card item to cart",getSafeErrorDetails(error));setMessage("تعذر إضافة المنتج. تحقق من توفره وحاول مجدداً.");}}finally{setBusy(false)}}
  return <article className="group relative overflow-hidden rounded-2xl border border-[var(--line)] bg-white transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/5">
    <Link href={href} className="block"><div className="relative aspect-square bg-[#f5f6f4]">{image?<><Image src={image} alt={title} fill sizes="(max-width:640px) 48vw,(max-width:1024px) 30vw,220px" className="object-cover transition duration-300 group-hover:scale-[1.03]"/><WatermarkOverlay seed={`product-${product.id}-0`} /></>:<div className="grid h-full place-items-center text-sm text-[var(--muted)]">لا توجد صورة</div>}{product.discount_price&&product.discount_price<product.price?<span className="absolute right-2 top-2 rounded-full bg-[var(--brand-green)] px-2.5 py-1 text-[10px] font-black text-[var(--ink)]">خصم</span>:null}</div>
      <div className="p-3 sm:p-4"><h3 className="line-clamp-2 min-h-10 text-sm font-bold leading-5">{title}</h3><p className="mt-1 truncate text-xs text-[var(--muted)]">{product.catalog_scope==="global"?"منتجات عالمية":productStoreName(product)}</p>{product.catalog_scope==="global"&&product.global_eta_days_min!=null&&product.global_eta_days_max!=null?<p className="mt-1 text-[11px] text-[var(--muted)]">توصيل دولي متوقع: {product.global_eta_days_min}–{product.global_eta_days_max} يومًا</p>:null}<div className="mt-3 flex flex-wrap items-baseline gap-2"><span className="font-extrabold text-[var(--ink)]">{needsSelection ? "يبدأ من " : ""}{formatPrice(shownPrice)}</span>{product.discount_price&&product.discount_price<product.price&&!variants.length?<del className="text-xs text-[var(--muted)]">{formatPrice(Number(product.price))}</del>:null}</div></div>
    </Link>
    <div className="flex items-center justify-between border-t border-[var(--line)] px-3 py-2.5 sm:px-4">{needsSelection ? <Link href={href} className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--brand-orange)]"><ShoppingBag size={16}/>اختر السعر</Link> : <button type="button" disabled={busy||!inStock||!canOrder||!hasPurchasableOption} onClick={addToCart} title={!canOrder?"المتجر مغلق مؤقتاً":undefined} className={`inline-flex items-center gap-1.5 text-xs font-extrabold disabled:opacity-60 ${canOrder?"text-[var(--brand-orange)]":"text-[var(--muted)]"}`}><ShoppingBag size={16}/>{!canOrder?"مغلق مؤقتاً":!inStock||!hasPurchasableOption?"غير متاح":"أضف للسلة"}</button>}<button type="button" disabled={busy} onClick={toggleFavorite} aria-label={favorite?"إزالة من المفضلة":"إضافة للمفضلة"} className={favorite?"text-red-500":"text-[var(--muted)] hover:text-red-500"}><Heart size={18} fill={favorite?"currentColor":"none"}/></button></div>{message?<p role="status" className="px-3 pb-2 text-[11px] text-[var(--muted)]">{message}</p>:null}
  </article>;
}

"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Heart, ShoppingBag } from "lucide-react";
import { useRouter } from "next/navigation";
import type { Product } from "@/lib/marketplace";
import { formatPrice, localized, productImage, vendorName } from "@/lib/marketplace";
import { createClient } from "@/lib/supabase/browser";
import { WatermarkOverlay } from "@/components/media/watermark-overlay";
import { vendorAcceptsOrders } from "@/lib/storefront-visibility";
import { canPurchaseProduct } from "@/lib/inventory";
import { getEffectiveOptionPrice, requiresPriceSelection } from "@/lib/product-price-options";

export function ProductCard({ product, isFavorite = false }: { product: Product; isFavorite?: boolean }) {
  const [favorite,setFavorite]=useState(isFavorite);const[busy,setBusy]=useState(false);const[message,setMessage]=useState("");const router=useRouter();const image=productImage(product.images);const href=`/products/${encodeURIComponent(product.slug||product.id)}`;const title=localized(product.name);const vendor=Array.isArray(product.vendor)?product.vendor[0]:product.vendor;const canOrder=vendorAcceptsOrders(vendor?.status,vendor?.is_open);const variants=(product.variants??[]).filter((variant)=>variant.is_available).sort((a,b)=>a.sort_order-b.sort_order);const needsSelection=requiresPriceSelection(variants.length);const inStock=canPurchaseProduct(vendor?.inventory_mode??"tracked",true,product.in_stock);
  const shownPrice=variants.length
    ?Math.min(...variants.map((variant)=>getEffectiveOptionPrice(Number(product.price),product.discount_price===null?null:Number(product.discount_price),Number(variant.price_delta))))
    :Number(product.discount_price&&product.discount_price<product.price?product.discount_price:product.price);
  async function toggleFavorite(){setBusy(true);setMessage("");try{const db=createClient();const{data:{user}}=await db.auth.getUser();if(!user){router.push(`/login?next=${encodeURIComponent(href)}`);return;}if(favorite){const{error}=await db.from("favorites").delete().eq("user_id",user.id).eq("product_id",product.id);if(error)throw error;setFavorite(false)}else{const{error}=await db.from("favorites").insert({user_id:user.id,product_id:product.id});if(error)throw error;setFavorite(true)}}catch{setMessage("تعذر تحديث المفضلة الآن.")}finally{setBusy(false)}}
  async function addToCart(){setBusy(true);setMessage("");try{const db=createClient();const{data:{user},error:userError}=await db.auth.getUser();if(userError)throw userError;if(!user){router.push(`/login?next=${encodeURIComponent(href)}`);return;}const{data:cart,error:cartError}=await db.from("carts").upsert({user_id:user.id,vendor_id:product.vendor_id},{onConflict:"user_id,vendor_id"}).select("id").single();if(cartError||!cart)throw cartError??new Error("cart_unavailable");const{error}=await db.from("cart_items").insert({cart_id:cart.id,product_id:product.id,variant_id:variants.length===1?variants[0].id:null,quantity:1,unit_price:0});if(error)throw error;window.dispatchEvent(new Event("matjark:cart-updated"));setMessage("أضيف المنتج إلى السلة.")}catch(error){console.error("Could not add product card item to cart",error);setMessage("تعذر إضافة المنتج. تحقق من توفره وحاول مجدداً.")}finally{setBusy(false)}}
  return <article className="group relative overflow-hidden rounded-2xl border border-[var(--line)] bg-white transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/5">
    <Link href={href} className="block"><div className="relative aspect-square bg-[#f5f6f4]">{image?<><Image src={image} alt={title} fill sizes="(max-width:640px) 48vw,(max-width:1024px) 30vw,220px" className="object-cover transition duration-300 group-hover:scale-[1.03]"/><WatermarkOverlay seed={`product-${product.id}-0`} /></>:<div className="grid h-full place-items-center text-sm text-[var(--muted)]">لا توجد صورة</div>}{product.discount_price&&product.discount_price<product.price?<span className="absolute right-2 top-2 rounded-full bg-[var(--brand-green)] px-2.5 py-1 text-[10px] font-black text-[var(--ink)]">خصم</span>:null}</div>
      <div className="p-3 sm:p-4"><h3 className="line-clamp-2 min-h-10 text-sm font-bold leading-5">{title}</h3><p className="mt-1 truncate text-xs text-[var(--muted)]">{vendorName(product.vendor)}</p><div className="mt-3 flex flex-wrap items-baseline gap-2"><span className="font-extrabold text-[var(--ink)]">{needsSelection ? "يبدأ من " : ""}{formatPrice(shownPrice)}</span>{product.discount_price&&product.discount_price<product.price&&!variants.length?<del className="text-xs text-[var(--muted)]">{formatPrice(Number(product.price))}</del>:null}</div></div>
    </Link>
    <div className="flex items-center justify-between border-t border-[var(--line)] px-3 py-2.5 sm:px-4">{needsSelection ? <Link href={href} className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--brand-orange)]"><ShoppingBag size={16}/>اختر السعر</Link> : <button disabled={busy||!inStock||!canOrder} onClick={addToCart} title={!canOrder?"المتجر مغلق مؤقتاً":undefined} className={`inline-flex items-center gap-1.5 text-xs font-extrabold disabled:opacity-60 ${canOrder?"text-[var(--brand-orange)]":"text-[var(--muted)]"}`}><ShoppingBag size={16}/>{!canOrder?"مغلق مؤقتاً":!inStock?"غير متاح":"أضف للسلة"}</button>}<button disabled={busy} onClick={toggleFavorite} aria-label={favorite?"إزالة من المفضلة":"إضافة للمفضلة"} className={favorite?"text-red-500":"text-[var(--muted)] hover:text-red-500"}><Heart size={18} fill={favorite?"currentColor":"none"}/></button></div>{message?<p role="status" className="px-3 pb-2 text-[11px] text-[var(--muted)]">{message}</p>:null}
  </article>;
}

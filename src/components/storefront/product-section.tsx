import Link from "next/link";
import type { Product } from "@/lib/marketplace";
import { ProductCard } from "./product-card";
export function ProductSection({title,eyebrow,products,href,failed=false}:{title:string;eyebrow?:string;products:Product[];href?:string;failed?:boolean}){
 return <section className="mx-auto max-w-7xl px-4 py-7 lg:px-8"><div className="mb-4 flex items-end justify-between gap-4"><div>{eyebrow?<p className="text-xs font-bold text-[#749a37]">{eyebrow}</p>:null}<h2 className="mt-1 text-xl font-black sm:text-2xl">{title}</h2></div>{href?<Link href={href} className="shrink-0 text-sm font-extrabold text-[var(--brand-orange)]">عرض الكل</Link>:null}</div>{products.length?<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">{products.map(product=><ProductCard key={product.id} product={product}/>)}</div>:<div role={failed?"status":undefined} className="rounded-2xl border border-dashed border-[var(--line)] bg-[var(--surface)] px-5 py-8 text-center text-sm text-[var(--muted)]">{failed?"تعذر تحميل المنتجات الآن. حاول التحديث.":"لا توجد منتجات متاحة في هذا القسم حالياً."}</div>}</section>;
}

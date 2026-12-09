"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Banner } from "@/lib/marketplace";
import { localized, safeRemoteImage } from "@/lib/marketplace";

export function BannerCarousel({ banners: inputBanners }: { banners: Banner[] }) {
  const banners = inputBanners.filter((banner) => safeRemoteImage(banner.image_desktop));
  const [index,setIndex]=useState(0);
  useEffect(()=>{if(banners.length<2)return;const timer=window.setInterval(()=>setIndex(i=>(i+1)%banners.length),6000);return()=>window.clearInterval(timer)},[banners.length]);
  if(!banners.length)return <section className="relative mx-auto mt-5 max-w-7xl overflow-hidden rounded-3xl bg-[#f7f8f6] px-6 py-8 sm:px-10 md:mt-8 md:py-12"><div className="relative z-10 max-w-xl"><span className="inline-flex rounded-full bg-[#eaf4d9] px-3 py-1.5 text-xs font-extrabold text-[#688d2e]">سوق المتاجر المحلية</span><h1 className="mt-4 text-3xl font-black leading-tight sm:text-4xl">كل ما تبحث عنه،<br/><span className="text-[var(--brand-orange)]">من متاجر قريبة منك.</span></h1><p className="mt-3 max-w-md text-sm leading-7 text-[var(--muted)]">اكتشف منتجات متاجر مجتمعك وتسوق بسهولة من مكان واحد.</p><Link href="/products" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[var(--brand-orange)] px-5 py-3 text-sm font-extrabold text-white">ابدأ التسوق <ArrowLeft size={17}/></Link></div><div className="pointer-events-none absolute -left-8 -top-14 h-60 w-60 rounded-full bg-[#eef5df] sm:h-80 sm:w-80"/><div className="pointer-events-none absolute -left-10 bottom-[-8rem] h-64 w-64 rounded-full bg-[#fff0db] sm:left-24"/></section>;
  const banner=banners[index];
  const content=<div className="relative aspect-[1.35/1] w-full overflow-hidden rounded-3xl bg-[var(--surface)] sm:aspect-[2.8/1]"><Image src={safeRemoteImage(banner.image_desktop)!} alt={localized(banner.title)} fill priority sizes="(max-width: 640px) 100vw, (max-width: 1280px) calc(100vw - 2rem), 1216px" className="hidden object-cover sm:block"/><Image src={safeRemoteImage(banner.image_mobile)||safeRemoteImage(banner.image_desktop)!} alt={localized(banner.title)} fill priority sizes="(max-width: 640px) calc(100vw - 2rem), 0px" className="object-cover sm:hidden"/>{banners.length>1?<div className="absolute bottom-3 left-3 flex items-center gap-1.5 sm:bottom-5 sm:left-5"><button aria-label="السابق" onClick={()=>setIndex(i=>(i-1+banners.length)%banners.length)} className="grid h-8 w-8 place-items-center rounded-full bg-white/90"><ArrowRight size={16}/></button>{banners.map((x,i)=><button aria-label={`الشريحة ${i+1}`} key={x.id} onClick={()=>setIndex(i)} className={`h-2 rounded-full ${i===index?"w-6 bg-[var(--brand-orange)]":"w-2 bg-white"}`}/>) }<button aria-label="التالي" onClick={()=>setIndex(i=>(i+1)%banners.length)} className="grid h-8 w-8 place-items-center rounded-full bg-white/90"><ArrowLeft size={16}/></button></div>:null}</div>;
  return <section className="mx-auto mt-5 max-w-7xl px-4 md:mt-8 lg:px-8">{banner.target_url?<Link href={banner.target_url}>{content}</Link>:content}</section>;
}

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
  if(!banners.length)return null;
  const banner=banners[index];
  const content=<div className="relative aspect-[1.35/1] w-full overflow-hidden rounded-3xl bg-[var(--surface)] sm:aspect-[2.8/1]"><Image src={safeRemoteImage(banner.image_desktop)!} alt={localized(banner.title)} fill priority sizes="(max-width: 640px) 100vw, (max-width: 1280px) calc(100vw - 2rem), 1216px" className="hidden object-cover sm:block"/><Image src={safeRemoteImage(banner.image_mobile)||safeRemoteImage(banner.image_desktop)!} alt={localized(banner.title)} fill priority sizes="(max-width: 640px) calc(100vw - 2rem), 0px" className="object-cover sm:hidden"/>{banners.length>1?<div className="absolute bottom-3 left-3 flex items-center gap-1.5 sm:bottom-5 sm:left-5"><button aria-label="السابق" onClick={()=>setIndex(i=>(i-1+banners.length)%banners.length)} className="grid h-8 w-8 place-items-center rounded-full bg-white/90"><ArrowRight size={16}/></button>{banners.map((x,i)=><button aria-label={`الشريحة ${i+1}`} key={x.id} onClick={()=>setIndex(i)} className={`h-2 rounded-full ${i===index?"w-6 bg-[var(--brand-orange)]":"w-2 bg-white"}`}/>) }<button aria-label="التالي" onClick={()=>setIndex(i=>(i+1)%banners.length)} className="grid h-8 w-8 place-items-center rounded-full bg-white/90"><ArrowLeft size={16}/></button></div>:null}</div>;
  return <section className="mx-auto mt-5 max-w-7xl px-4 md:mt-8 lg:px-8">{banner.target_url?<Link href={banner.target_url}>{content}</Link>:content}</section>;
}

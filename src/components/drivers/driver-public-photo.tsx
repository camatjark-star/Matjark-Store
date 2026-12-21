"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

export function DriverPublicPhoto({ orderId, name }: { orderId: string; name: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void fetch(`/api/orders/${encodeURIComponent(orderId)}/driver-photo`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => response.ok ? await response.json() as { photoUrl?: string | null } : null)
      .then((result) => { if (!controller.signal.aborted) setSrc(result?.photoUrl || null); })
      .catch(() => { if (!controller.signal.aborted) setSrc(null); });
    return () => controller.abort();
  }, [orderId]);
  return <div className="relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--surface)] font-black" aria-label={`صورة ${name}`}>
    {src ? <Image src={src} alt={`صورة ${name}`} fill sizes="48px" unoptimized className="object-cover"/> : <span aria-hidden="true">{name.slice(0, 1) || "س"}</span>}
  </div>;
}

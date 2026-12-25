"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

export function DriverOfferRealtimeRefresh({ driverId }: { driverId: string }) {
  const router = useRouter();
  useEffect(() => {
    const client = createClient();
    const channel = client.channel("platform-driver-offers:" + driverId)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "driver_delivery_offers",
        filter: "driver_id=eq." + driverId,
      }, () => router.refresh())
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [driverId, router]);
  return null;
}

export function OfferDeadline({ expiresAt }: { expiresAt: string }) {
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    const update = () => setRemaining(Math.max(0, new Date(expiresAt).getTime() - Date.now()));
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, [expiresAt]);
  const totalSeconds = Math.ceil(remaining / 1000);
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return <span className={remaining > 0 ? "font-extrabold text-orange-700" : "font-bold text-red-700"} aria-live="polite">
    {remaining > 0 ? "المهلة المتبقية " + minutes + ":" + seconds : "انتهت المهلة — يجري توزيع الطلب"}
  </span>;
}

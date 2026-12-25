"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

export function CustomerDeliveryProgressRealtime({ orderId }: { orderId: string }) {
  const router = useRouter();
  useEffect(() => {
    const client = createClient();
    const channel = client.channel(`customer-delivery-progress:${orderId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "driver_delivery_stage_events", filter: `order_id=eq.${orderId}` }, () => router.refresh())
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [orderId, router]);
  return null;
}

import { transitionDriverOrder } from "@/app/actions";

export function DriverOrderStatusForm({ orderId, status }: { orderId: string; status: string }) {
  if (status === "ready") return <form action={transitionDriverOrder} className="mt-4"><input type="hidden" name="order_id" value={orderId}/><input type="hidden" name="status" value="out_for_delivery"/><button className="min-h-12 w-full rounded-xl bg-[var(--brand-orange)] px-4 py-3 font-extrabold text-white">تأكيد استلام الطلب وبدء التوصيل</button></form>;
  if (status === "out_for_delivery") return <form action={transitionDriverOrder} className="mt-4"><input type="hidden" name="order_id" value={orderId}/><input type="hidden" name="status" value="delivered"/><button className="min-h-12 w-full rounded-xl bg-emerald-700 px-4 py-3 font-extrabold text-white">تأكيد تسليم الطلب</button></form>;
  return null;
}

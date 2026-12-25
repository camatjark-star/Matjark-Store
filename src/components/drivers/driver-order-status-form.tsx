import { recordDriverDeliveryStage } from "@/app/actions";

export function DriverOrderStatusForm({ orderId, status, arrivedStore, arrivedCustomer }: { orderId: string; status: string; arrivedStore: string | null; arrivedCustomer: string | null }) {
  if (["accepted", "preparing", "ready"].includes(status) && !arrivedStore) return <StageForm orderId={orderId} stage="arrived_store" label="تسجيل الوصول إلى المتجر"/>;
  if (status === "ready" && arrivedStore) return <StageForm orderId={orderId} stage="picked_up" label="تأكيد استلام الطلب وبدء التوصيل"/>
  if (status === "out_for_delivery" && !arrivedCustomer) return <StageForm orderId={orderId} stage="arrived_customer" label="تسجيل الوصول إلى العميل"/>
  if (status === "out_for_delivery" && arrivedCustomer) return <StageForm orderId={orderId} stage="delivered" label="تأكيد تسليم الطلب" success/>
  return null;
}

function StageForm({ orderId, stage, label, success = false }: { orderId: string; stage: string; label: string; success?: boolean }) {
  return <form action={recordDriverDeliveryStage} className="mt-4"><input type="hidden" name="order_id" value={orderId}/><input type="hidden" name="stage" value={stage}/><button className={`min-h-12 w-full rounded-xl px-4 py-3 font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${success ? "bg-emerald-700 focus-visible:ring-emerald-700" : "bg-[var(--brand-orange)] focus-visible:ring-orange-700"}`}>{label}</button></form>;
}

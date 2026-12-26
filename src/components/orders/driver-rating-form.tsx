import { rateDriverForOrder } from "@/app/actions";

export function DriverRatingForm({ orderId }: { orderId: string }) {
  return <form action={rateDriverForOrder} className="mt-3 grid gap-3 rounded-xl bg-[var(--surface)] p-3">
    <input type="hidden" name="order_id" value={orderId}/>
    <label className="grid gap-1 text-sm font-bold">التقييم<select name="rating" defaultValue="5" className="min-h-11 rounded-lg border border-[var(--line)] bg-white px-3"><option value="5">ممتاز — 5</option><option value="4">جيد جدًا — 4</option><option value="3">جيد — 3</option><option value="2">مقبول — 2</option><option value="1">ضعيف — 1</option></select></label>
    <label className="grid gap-1 text-sm font-bold">تعليق (اختياري)<textarea name="comment" maxLength={1000} rows={2} className="rounded-lg border border-[var(--line)] bg-white p-3 font-normal"/></label>
    <button className="min-h-10 rounded-lg bg-[var(--brand-orange)] px-4 py-2 text-sm font-bold text-white">إرسال التقييم</button>
  </form>;
}

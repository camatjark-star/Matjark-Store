import { requireDriver } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function DriverRatingsPage() {
  const { db } = await requireDriver("/driver/ratings");
  const { data, error } = await db.rpc("get_my_driver_ratings");
  if (error) throw error;
  const ratings = (data ?? []) as Array<{ rating: number; comment: string | null; created_at: string }>;
  const average = ratings.length ? ratings.reduce((sum, item) => sum + item.rating, 0) / ratings.length : null;
  return <section><h1 className="text-2xl font-black">تقييماتي</h1><p className="mt-2 text-sm text-[var(--muted)]">تقييمات طلبات التوصيل المكتملة فقط، دون إظهار بيانات العملاء.</p>{average !== null ? <p className="mt-4 rounded-xl bg-white p-4 text-sm">المتوسط: <b>{average.toFixed(1)} من 5</b> · {ratings.length} تقييم</p> : null}{ratings.length ? <ul className="mt-4 grid gap-3">{ratings.map((item, index) => <li key={`${item.created_at}-${index}`} className="rounded-2xl border border-[var(--line)] bg-white p-4"><div className="flex justify-between gap-3"><b>{"★".repeat(item.rating)}{"☆".repeat(5 - item.rating)}</b><time className="text-xs text-[var(--muted)]">{new Date(item.created_at).toLocaleDateString("ar-EG")}</time></div>{item.comment ? <p className="mt-2 text-sm leading-6">{item.comment}</p> : null}</li>)}</ul> : <p className="mt-4 rounded-xl bg-white p-5 text-sm text-[var(--muted)]">لا توجد تقييمات بعد.</p>}</section>;
}

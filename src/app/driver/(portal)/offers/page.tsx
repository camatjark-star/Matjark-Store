import { requireDriver } from "@/lib/auth";
import { respondToPlatformDriverOffer } from "@/app/actions";
import { DriverOfferRealtimeRefresh, OfferDeadline } from "@/components/drivers/platform-driver-offers-client";

export const dynamic = "force-dynamic";

type PlatformOffer = {
  offer_id: string;
  order_id: string;
  order_number: string;
  store_name: string;
  pickup_city: string | null;
  pickup_region: string | null;
  delivery_city: string | null;
  expires_at: string;
  offered_at: string;
};

export default async function DriverOffersPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; declined?: string; expired?: string }>;
}) {
  const [{ db, user }, params] = await Promise.all([requireDriver("/driver/offers"), searchParams]);
  const { data, error } = await db.rpc("get_my_platform_driver_offers");
  if (error) throw error;
  const offers = (data ?? []) as PlatformOffer[];

  return (
    <section>
      <DriverOfferRealtimeRefresh driverId={user.id} />
      <h1 className="text-2xl font-black">عروض توصيل المنصة</h1>
      <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
        تصلك هنا الطلبات التي تناسب مناطق عملك. يظهر موقع التسليم على مستوى المدينة قبل القبول، وتظهر التفاصيل الكاملة بعد إسناد الطلب إليك.
      </p>
      {params.error ? <p role="alert" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">{params.error === "expired" ? "انتهت مهلة العرض أو قبله سائق آخر." : "تعذر الرد على العرض. حدّث القائمة وحاول مجددًا."}</p> : null}
      {params.declined ? <p role="status" className="mt-4 rounded-xl bg-[#eef5df] p-3 text-sm">تم رفض العرض وإرساله إلى السائق التالي.</p> : null}
      {params.expired ? <p role="status" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm">انتهت المهلة؛ ينتقل الطلب إلى السائق التالي أو إلى الإدارة.</p> : null}
      {offers.length ? (
        <ul className="mt-5 grid gap-3 lg:grid-cols-2">
          {offers.map((offer) => (
            <li key={offer.offer_id} className="rounded-2xl border border-orange-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-[var(--brand-orange)]">طلب توصيل من المنصة</p>
                  <h2 className="mt-1 text-lg font-black">طلب {offer.order_number}</h2>
                </div>
                <OfferDeadline expiresAt={offer.expires_at} />
              </div>
              <dl className="mt-4 grid gap-2 rounded-xl bg-[var(--surface)] p-3 text-sm">
                <div className="flex justify-between gap-3"><dt className="text-[var(--muted)]">الاستلام من</dt><dd className="text-start font-bold">{offer.store_name}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-[var(--muted)]">منطقة المتجر</dt><dd className="text-start">{[offer.pickup_city, offer.pickup_region].filter(Boolean).join(" / ") || "غير محددة"}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-[var(--muted)]">مدينة التسليم</dt><dd className="text-start">{offer.delivery_city || "تظهر بعد قبول الطلب"}</dd></div>
              </dl>
              <div className="mt-4 flex flex-wrap gap-2">
                <form action={respondToPlatformDriverOffer}>
                  <input type="hidden" name="offer_id" value={offer.offer_id} />
                  <button name="decision" value="accept" className="min-h-11 rounded-xl bg-emerald-700 px-5 text-sm font-extrabold text-white">قبول الطلب</button>
                </form>
                <form action={respondToPlatformDriverOffer}>
                  <input type="hidden" name="offer_id" value={offer.offer_id} />
                  <button name="decision" value="decline" className="min-h-11 rounded-xl border border-[var(--line)] px-5 text-sm font-bold">رفض</button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="mt-5 rounded-2xl border border-[var(--line)] bg-white p-5 text-sm text-[var(--muted)]">لا توجد عروض نشطة. عند وصول عرض مناسب سيظهر هنا لحظيًا.</p>}
    </section>
  );
}

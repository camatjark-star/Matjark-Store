"use client";

import { useEffect } from "react";
import { appOrigins, appRoutes } from "@/lib/app-origins";

export default function BecomeMerchantRedirectPage() {
  const destination = `${appOrigins.control}${appRoutes.controlMerchantApplication}`;

  useEffect(() => {
    window.location.replace(destination);
  }, [destination]);

  return (
    <main className="mx-auto flex min-h-[50vh] max-w-3xl flex-col items-center justify-center gap-4 px-4 text-center">
      <p>جارٍ تحويلك إلى صفحة التسجيل كبائع...</p>
      <a className="text-primary underline" href={destination}>اضغط هنا إذا لم يتم تحويلك تلقائيًا</a>
    </main>
  );
}

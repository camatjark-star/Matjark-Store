"use client";

import { useEffect } from "react";

export function ExternalAppRedirect({ target }: { target: string }) {
  useEffect(() => {
    window.location.assign(target);
  }, [target]);

  return (
    <main className="mx-auto flex min-h-[50vh] max-w-3xl flex-col items-center justify-center gap-4 px-4 text-center">
      <p>جارٍ تحويلك إلى صفحة التسجيل كبائع...</p>
      <a className="text-primary underline" href={target}>اضغط هنا إذا لم يتم تحويلك تلقائيًا</a>
    </main>
  );
}

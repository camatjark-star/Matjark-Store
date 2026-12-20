"use client";

import { useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";

export function NavigationScrollManager() {
  const pathname = usePathname();
  const previousPathname = useRef(pathname);
  const popNavigation = useRef(false);
  const initialEffect = useRef(true);

  useLayoutEffect(() => {
    const onPopState = () => {
      popNavigation.current = true;
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useLayoutEffect(() => {
    if (initialEffect.current) {
      initialEffect.current = false;
      if (!window.location.hash) {
        window.scrollTo({ top: 0, left: window.scrollX, behavior: "auto" });
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
      }
      return;
    }
    if (previousPathname.current === pathname) {
      popNavigation.current = false;
      return;
    }

    previousPathname.current = pathname;
    if (popNavigation.current) {
      popNavigation.current = false;
      return;
    }

    if (window.location.hash) return;

    window.scrollTo({ top: 0, left: window.scrollX, behavior: "auto" });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [pathname]);

  return null;
}

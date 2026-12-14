"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import type { ThemePreference } from "@/lib/theme";
import { t } from "@/i18n";

export function AppearanceControl({ initialTheme, compact = false }: { initialTheme: ThemePreference; compact?: boolean }) {
  const [theme, setTheme] = useState(initialTheme);

  useEffect(() => {
    const sync = (event: Event) => {
      const value = (event as CustomEvent<ThemePreference>).detail;
      if (value === "light" || value === "dark" || value === "system") setTheme(value);
    };
    window.addEventListener("matjark-theme-change", sync);
    return () => window.removeEventListener("matjark-theme-change", sync);
  }, []);

  function changeTheme(value: ThemePreference) {
    setTheme(value);
    document.documentElement.dataset.theme = value;
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = "matjark-theme=" + value + "; Path=/; Max-Age=31536000; SameSite=Lax" + secure;
    window.dispatchEvent(new CustomEvent("matjark-theme-change", { detail: value }));
  }

  const Icon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;
  return (
    <label style={{ display: "none" }} className={"inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-raised)] px-2.5 text-sm text-[var(--ink)] " + (compact ? "max-w-[12rem]" : "w-fit")}>
      <Icon aria-hidden="true" size={17} className="shrink-0 text-[var(--brand-orange)]" />
      <span className={compact ? "sr-only" : "shrink-0 font-bold"}>{t("appearance.label")}</span>
      <select
        aria-label={t("appearance.label")}
        title={t("appearance.label")}
        value={theme}
        onChange={(event) => changeTheme(event.target.value as ThemePreference)}
        className="min-w-0 cursor-pointer bg-transparent py-1 font-bold outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-orange)]"
      >
        <option value="light">{t("appearance.light")}</option>
        <option value="dark">{t("appearance.dark")}</option>
        <option value="system">{t("appearance.system")}</option>
      </select>
    </label>
  );
}

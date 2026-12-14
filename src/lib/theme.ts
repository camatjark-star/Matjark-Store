import { cookies } from "next/headers";

export type ThemePreference = "light" | "dark" | "system";

export async function getThemePreference(): Promise<ThemePreference> {
  const value = (await cookies()).get("matjark-theme")?.value;
  return value === "light" || value === "dark" || value === "system" ? value : "system";
}

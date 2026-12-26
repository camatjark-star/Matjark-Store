const production = process.env.NODE_ENV === "production";

function appOrigin(value: string | undefined, development: string, live: string) {
  const candidate = value?.trim() || (production ? live : development);
  return candidate.replace(/\/+$/, "");
}

/** Public base URLs for navigation between the three separately deployed apps. */
export const appOrigins = Object.freeze({
  customer: appOrigin(process.env.NEXT_PUBLIC_CUSTOMER_APP_URL, "http://localhost:3000", "https://matjark.store"),
  control: appOrigin(process.env.NEXT_PUBLIC_CONTROL_APP_URL, "http://localhost:3001", "https://control.matjark.store"),
  driver: appOrigin(process.env.NEXT_PUBLIC_DRIVER_APP_URL, "http://localhost:3002", "https://driver.matjark.store"),
});

const production = process.env.NODE_ENV === "production";

export const supabaseCookieOptions = Object.freeze({
  ...(production ? {} : { name: "matjark-customer-auth" }),
  path: "/",
  sameSite: "lax" as const,
  secure: production,
  httpOnly: false,
});

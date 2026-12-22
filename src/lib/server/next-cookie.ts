import { isProd } from "./env";

/** Where to go after sign-in, carried across the round trip to Google (never in the redirect URL). */
export const NEXT_COOKIE = "ql_next";

export const nextCookieOptions = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: isProd(),
  path: "/auth",
  maxAge,
});

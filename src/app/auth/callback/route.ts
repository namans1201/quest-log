import { connection, NextResponse, type NextRequest } from "next/server";
import { onVercel } from "@/lib/server/env";
import { syncConfig } from "@/lib/server/guard";
import { NEXT_COOKIE, nextCookieOptions } from "@/lib/server/next-cookie";
import { requestClient } from "@/lib/server/supabase";
import { safeNext, siteOrigin } from "@/lib/server/urls";

/** Google (via Supabase) comes back here with a one-time code. */
export async function GET(req: NextRequest) {
  await connection();
  const config = syncConfig();
  if (config instanceof NextResponse) return config;

  const origin = siteOrigin(req, onVercel());
  const session = requestClient(req, config);
  let target = "/?signin=failed";
  const code = req.nextUrl.searchParams.get("code");
  if (code) {
    try {
      const { error } = await session.client.auth.exchangeCodeForSession(code);
      if (error) console.error("[auth] sign-in failed", error.message);
      else target = safeNext(req.cookies.get(NEXT_COOKIE)?.value);
    } catch (e) {
      console.error("[auth] sign-in failed", e);
    }
  }
  const res = NextResponse.redirect(origin + target, 303);
  res.headers.set("Cache-Control", "no-store");
  res.cookies.set(NEXT_COOKIE, "", nextCookieOptions(0));
  return session.apply(res);
}

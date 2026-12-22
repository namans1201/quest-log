import { connection, NextResponse, type NextRequest } from "next/server";
import { onVercel } from "@/lib/server/env";
import { syncConfig } from "@/lib/server/guard";
import { NEXT_COOKIE, nextCookieOptions } from "@/lib/server/next-cookie";
import { requestClient } from "@/lib/server/supabase";
import { safeNext, siteOrigin } from "@/lib/server/urls";

/** GET ?next=/board: off to Google, always showing the account chooser. */
export async function GET(req: NextRequest) {
  await connection();
  const config = syncConfig();
  if (config instanceof NextResponse) return config;

  const origin = siteOrigin(req, onVercel());
  const session = requestClient(req, config);
  const { data, error } = await session.client.auth.signInWithOAuth({
    provider: "google",
    options: {
      // No query string: Supabase's allow-list has to match this exactly, or it falls back to the Site URL.
      redirectTo: `${origin}/auth/callback`,
      queryParams: { prompt: "select_account" },
      skipBrowserRedirect: true,
    },
  });
  if (error || !data.url) {
    console.error("[auth] could not start sign-in", error?.message);
    return NextResponse.redirect(`${origin}/?signin=failed`, 303);
  }
  const res = NextResponse.redirect(data.url, 303);
  res.headers.set("Cache-Control", "no-store");
  res.cookies.set(NEXT_COOKIE, safeNext(req.nextUrl.searchParams.get("next")), nextCookieOptions(600));
  return session.apply(res);
}

import { NextResponse, type NextRequest } from "next/server";
import { onVercel, supabaseConfig } from "@/lib/server/env";
import { checkSession, requestClient } from "@/lib/server/supabase";
import { siteOrigin } from "@/lib/server/urls";

/**
 * Sync mode only: keeps the session fresh on visits to the private pages and sends signed-out visitors
 * to the title screen. A convenience, not the lock: every API handler checks for itself.
 */
export async function proxy(req: NextRequest) {
  const config = supabaseConfig();
  if (config.mode === "local") return NextResponse.next();
  if (config.mode === "misconfigured") {
    console.error(`[config] ${config.reason}`);
    return new NextResponse("Server misconfigured.\n", { status: 500, headers: { "Cache-Control": "no-store" } });
  }

  // Captured first: refreshing the session rewrites the request's cookies, not its URL.
  const back = new URL(req.nextUrl.pathname + req.nextUrl.search, siteOrigin(req, onVercel()));
  back.searchParams.delete("_rsc");

  let session: ReturnType<typeof requestClient> | null = null;
  // No session cookie: nothing to verify, so no round trip.
  if (req.cookies.getAll().some((c) => c.name.startsWith("sb-") && /-auth-token(\.\d+)?$/.test(c.name))) {
    session = requestClient(req, config);
    // If Supabase is unreachable, show the page; its API calls report the problem.
    if ((await checkSession(session.client)) !== "signed-out") return session.apply(NextResponse.next({ request: req }));
  }

  const home = new URL("/", back);
  home.searchParams.set("next", back.pathname + back.search);
  const res = NextResponse.redirect(home);
  res.headers.set("Cache-Control", "no-store");
  return session ? session.apply(res) : res;
}

export const config = {
  // Only the private pages: static files and "/" never cost an auth round trip. Prefetches are skipped so
  // they can't spend a refresh token, or leave a redirect in the router's cache.
  matcher: [
    {
      source: "/board/:path*",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "next-router-segment-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
    {
      source: "/leaderboard/:path*",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "next-router-segment-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
    {
      source: "/admin/:path*",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "next-router-segment-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};

import { createServerClient } from "@supabase/ssr";
import { createClient, isAuthRetryableFetchError } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextRequest, NextResponse } from "next/server";
import { isProd } from "./env";

/** All auth is server-side: nothing here may be imported by client code. */

type Config = { url: string; key: string };
type CookieOptions = Record<string, unknown>;

const SESSION_COOKIE_RE = /^sb-.+-auth-token(\.\d+)?$/;
const cookieOptions = () => ({ path: "/", sameSite: "lax" as const, httpOnly: true, secure: isProd() });

/** A hung Supabase must not hang the function. */
const timedFetch: typeof fetch = (input, init) =>
  fetch(input, { ...init, cache: "no-store", signal: init?.signal ?? AbortSignal.timeout(10_000) });

/**
 * One client per request, with the session kept in the request's cookies. Cookie changes are collected
 * and written onto whatever response is finally returned (`apply`).
 */
export function requestClient(req: NextRequest, config: Config) {
  const pending = new Map<string, { value: string; options: CookieOptions }>();
  const headers: Record<string, string> = {};
  const state = { signingOut: false };

  const write = (name: string, value: string, options: CookieOptions) => {
    // Later reads in this request (and the page render behind the proxy) see the new value.
    if (value) req.cookies.set(name, value);
    else req.cookies.delete(name);
    pending.set(name, { value, options: { ...options, ...cookieOptions() } });
  };

  const client: SupabaseClient = createServerClient(config.url, config.key, {
    cookieOptions: cookieOptions(),
    global: { fetch: timedFetch },
    cookies: {
      getAll: () => req.cookies.getAll().map(({ name, value }) => ({ name, value })),
      setAll: (list, extra) => {
        // Two requests can race to spend the same refresh token. The loser must not wipe the cookies the
        // winner just wrote (nor the PKCE verifier of a sign-in under way in another tab), so a bare
        // "delete" is only honoured when signing out.
        const renewing = list.some((c) => c.value && SESSION_COOKIE_RE.test(c.name));
        for (const c of list) {
          if (!c.value && !renewing && !state.signingOut) continue;
          write(c.name, c.value, c.options);
        }
        Object.assign(headers, extra);
      },
    },
  });

  return {
    client,
    /** Ends the session on this device, even if Supabase can't be reached. */
    async signOut() {
      state.signingOut = true;
      try {
        await client.auth.signOut({ scope: "local" });
      } catch (e) {
        console.error("[auth] sign-out request failed", e);
      }
      for (const { name } of req.cookies.getAll()) if (name.startsWith("sb-")) write(name, "", { maxAge: 0 });
    },
    apply<R extends NextResponse>(res: R): R {
      for (const [name, c] of pending) res.cookies.set(name, c.value, c.options);
      if (pending.size) {
        for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
        res.headers.set("Cache-Control", "private, no-store");
      }
      return res;
    },
  };
}

export type SessionCheck = "ok" | "signed-out" | "unavailable";

/** Verifies the access token's signature (refreshing it first if it has expired). */
export async function checkSession(client: SupabaseClient): Promise<SessionCheck> {
  try {
    const { data, error } = await client.auth.getClaims();
    if (data?.claims?.sub) return "ok";
    if (error && isAuthRetryableFetchError(error)) {
      console.error("[auth] could not reach Supabase", error.message);
      return "unavailable";
    }
    return "signed-out";
  } catch (e) {
    console.error("[auth] unreadable session", e);
    return "signed-out";
  }
}

/** No session and no cookies: only for `ql_keepalive`. */
export const anonymousClient = (config: Config) =>
  createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: timedFetch },
  });

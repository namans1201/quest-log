import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { onVercel, supabaseConfig } from "./env";
import { checkSession, requestClient } from "./supabase";
import { siteOrigin } from "./urls";

export const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export const unavailable = () => json({ error: "storage_unavailable" }, 502);

/** The Supabase settings, or the response to send when there are none (501) or only half (500). */
export function syncConfig(): { url: string; key: string } | NextResponse {
  const config = supabaseConfig();
  if (config.mode === "sync") return config;
  if (config.mode === "local")
    return json({ error: "sync_not_configured", message: "Sync is not configured; the app is in local mode." }, 501);
  console.error(`[config] ${config.reason}`);
  return json({ error: "server_misconfigured" }, 500);
}

/** CSRF: a browser sends Origin on every cross-site write, so a foreign one is refused. */
export function foreignOrigin(req: NextRequest): NextResponse | null {
  const origin = req.headers.get("origin");
  return origin !== null && origin !== siteOrigin(req, onVercel()) ? json({ error: "bad_origin" }, 403) : null;
}

/**
 * Every handler checks for itself: configured, same-site, JSON, and a verified session.
 * What the signed-in person may actually do is decided by the database.
 */
export async function withUser(
  req: NextRequest,
  opts: { write?: boolean; body?: boolean },
  handle: (db: SupabaseClient) => Promise<NextResponse>,
): Promise<NextResponse> {
  const config = syncConfig();
  if (config instanceof NextResponse) return config;
  if (opts.write) {
    const refused = foreignOrigin(req);
    if (refused) return refused;
  }
  if (opts.body && req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
    return json({ error: "content-type must be application/json" }, 415);

  try {
    const session = requestClient(req, config);
    const check = await checkSession(session.client);
    const res =
      check === "ok" ? await handle(session.client) : check === "signed-out" ? json({ error: "signed_out" }, 401) : unavailable();
    return session.apply(res);
  } catch (e) {
    console.error(`[api] ${req.method} ${req.nextUrl.pathname} failed`, e);
    return unavailable();
  }
}

/** SQLSTATEs raised by supabase/schema.sql. */
const DB_STATUS: Record<string, number> = { QL400: 400, QL401: 403, QL403: 403, QL404: 404, QL409: 409, QL422: 422, "23514": 400 };

/** Calls a `ql_*` function as the signed-in user. */
export async function rpc(
  db: SupabaseClient,
  fn: string,
  args: Record<string, unknown>,
): Promise<{ ok: true; data: unknown } | { ok: false; res: NextResponse }> {
  const { data, error } = await db.rpc(fn, args);
  if (!error) return { ok: true, data };
  const status = DB_STATUS[error.code];
  if (status) return { ok: false, res: json({ error: error.code === "23514" ? "invalid" : error.message }, status) };
  console.error(`[db] ${fn} failed`, { code: error.code, message: error.message });
  return { ok: false, res: unavailable() };
}

/** Parse a JSON body safely (400 on malformed). */
export async function readJson(req: Request): Promise<{ ok: true; body: unknown } | { ok: false; res: NextResponse }> {
  try {
    const text = await req.text();
    if (text.length > 20_000) return { ok: false, res: json({ error: "body too large" }, 413) };
    return { ok: true, body: JSON.parse(text) };
  } catch {
    return { ok: false, res: json({ error: "invalid JSON body" }, 400) };
  }
}

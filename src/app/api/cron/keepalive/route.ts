import { createHash, timingSafeEqual } from "node:crypto";
import { connection, type NextRequest } from "next/server";
import { cronSecret, isProd, supabaseConfig } from "@/lib/server/env";
import { json, unavailable } from "@/lib/server/guard";
import { anonymousClient } from "@/lib/server/supabase";

/** Constant-time string comparison (hashes first so lengths never leak). */
const safeEqual = (a: string, b: string) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

/** Daily Vercel cron: one cheap query so a quiet free Supabase project isn't paused. */
export async function GET(req: NextRequest) {
  await connection();
  const secret = cronSecret();
  // In production a missing secret closes the route rather than opening it.
  if (secret ? !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`) : isProd()) {
    if (!secret) console.error("[keepalive] CRON_SECRET is not set");
    return json({ error: "unauthorized" }, 401);
  }
  const config = supabaseConfig();
  if (config.mode === "local") return json({ ok: true, skipped: "sync not configured" });
  if (config.mode === "misconfigured") {
    console.error(`[config] ${config.reason}`);
    return json({ error: "server_misconfigured" }, 500);
  }
  const { error } = await anonymousClient(config).rpc("ql_keepalive");
  if (error) {
    console.error("[keepalive] failed", { code: error.code, message: error.message });
    return unavailable();
  }
  return json({ ok: true });
}

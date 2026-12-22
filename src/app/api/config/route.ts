import { connection } from "next/server";
import { supabaseConfig } from "@/lib/server/env";
import { json } from "@/lib/server/guard";

/** Tells the client which mode is active. Read at request time (env vars are runtime values). */
export async function GET() {
  await connection();
  const config = supabaseConfig();
  if (config.mode === "misconfigured") {
    console.error(`[config] ${config.reason}`);
    return json({ error: "server_misconfigured" }, 500);
  }
  return json({ mode: config.mode });
}

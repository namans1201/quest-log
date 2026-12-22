import { connection, type NextRequest } from "next/server";
import { json, rpc, withUser } from "@/lib/server/guard";
import { parseDay } from "@/lib/server/validate";

/** GET ?today=YYYY-MM-DD (the viewer's local date). */
export async function GET(req: NextRequest) {
  await connection();
  return withUser(req, {}, async (db) => {
    const today = parseDay(req.nextUrl.searchParams.get("today"));
    if (!today.ok) return json({ error: today.error }, 400);
    const r = await rpc(db, "ql_leaderboard", { p_today: today.value });
    return r.ok ? json(r.data) : r.res;
  });
}

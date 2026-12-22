import { connection, type NextRequest } from "next/server";
import { json, rpc, withUser } from "@/lib/server/guard";

/** GET ?rev=N: players, favourites and records, or only `me` for someone who isn't a member. */
export async function GET(req: NextRequest) {
  await connection();
  return withUser(req, {}, async (db) => {
    const raw = req.nextUrl.searchParams.get("rev");
    const known = raw !== null && /^\d{1,15}$/.test(raw) ? Number(raw) : null;
    const r = await rpc(db, "ql_state", { p_rev: known });
    return r.ok ? json({ ...(r.data as object), serverTime: Date.now() }) : r.res;
  });
}

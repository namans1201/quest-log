import type { NextRequest } from "next/server";
import { json, readJson, rpc, withUser } from "@/lib/server/guard";
import { isObj, parseFavorites, parseId } from "@/lib/server/validate";

/** PUT { playerId, gameIds }: replaces the player's favourites (unknown game ids are dropped). */
export async function PUT(req: NextRequest) {
  return withUser(req, { write: true, body: true }, async (db) => {
    const body = await readJson(req);
    if (!body.ok) return body.res;
    const b = body.body;
    if (!isObj(b)) return json({ error: "body must be a JSON object" }, 400);
    const pid = parseId(b.playerId, "playerId");
    if (!pid.ok) return json({ error: pid.error }, 400);
    const ids = parseFavorites(b.gameIds);
    if (!ids.ok) return json({ error: ids.error }, 400);
    const r = await rpc(db, "ql_set_favorites", { p_player: pid.value, p_games: ids.value });
    return r.ok ? json({ ok: true, gameIds: ids.value }) : r.res;
  });
}

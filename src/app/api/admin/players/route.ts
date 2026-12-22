import type { NextRequest } from "next/server";
import { json, readJson, rpc, withUser } from "@/lib/server/guard";
import { parsePlayerInput } from "@/lib/server/validate";

/** POST { id?, name, avatar, color } -> 201 { player } */
export async function POST(req: NextRequest) {
  return withUser(req, { write: true, body: true }, async (db) => {
    const body = await readJson(req);
    if (!body.ok) return body.res;
    const p = parsePlayerInput(body.body, false);
    if (!p.ok) return json({ error: p.error }, 400);
    const player = { ...p.value, id: p.value.id || `u-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}` };
    const r = await rpc(db, "ql_admin_add_player", {
      p_id: player.id,
      p_name: player.name,
      p_avatar: player.avatar,
      p_color: player.color,
    });
    return r.ok ? json({ ok: true, player }, 201) : r.res;
  });
}

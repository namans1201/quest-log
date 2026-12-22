import type { NextRequest } from "next/server";
import { json, readJson, rpc, withUser } from "@/lib/server/guard";
import { parseId, parsePlayerPatch } from "@/lib/server/validate";

type Ctx = RouteContext<"/api/admin/players/[id]">;

/** PATCH { name?, avatar?, color? } */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  return withUser(req, { write: true, body: true }, async (db) => {
    const id = parseId((await ctx.params).id);
    if (!id.ok) return json({ error: id.error }, 400);
    const body = await readJson(req);
    if (!body.ok) return body.res;
    const patch = parsePlayerPatch(body.body);
    if (!patch.ok) return json({ error: patch.error }, 400);
    const { name = null, avatar = null, color = null } = patch.value;
    const r = await rpc(db, "ql_admin_update_player", { p_id: id.value, p_name: name, p_avatar: avatar, p_color: color });
    return r.ok ? json({ ok: true, player: { id: id.value, ...patch.value } }) : r.res;
  });
}

/** DELETE: removes the player, their history and their emails' access. */
export async function DELETE(req: NextRequest, ctx: Ctx) {
  return withUser(req, { write: true }, async (db) => {
    const id = parseId((await ctx.params).id);
    if (!id.ok) return json({ error: id.error }, 400);
    const r = await rpc(db, "ql_admin_remove_player", { p_id: id.value });
    return r.ok ? json({ ok: true }) : r.res;
  });
}

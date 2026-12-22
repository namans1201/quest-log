import type { NextRequest } from "next/server";
import { json, readJson, rpc, withUser } from "@/lib/server/guard";
import { isObj, parseEmail, parseId } from "@/lib/server/validate";

/** POST { email, playerId }: lets that Google account sign in as the player. */
export async function POST(req: NextRequest) {
  return withUser(req, { write: true, body: true }, async (db) => {
    const body = await readJson(req);
    if (!body.ok) return body.res;
    const b = body.body;
    if (!isObj(b)) return json({ error: "body must be a JSON object" }, 400);
    const email = parseEmail(b.email);
    if (!email.ok) return json({ error: email.error }, 400);
    const playerId = parseId(b.playerId, "playerId");
    if (!playerId.ok) return json({ error: playerId.error }, 400);
    const r = await rpc(db, "ql_admin_link_email", { p_email: email.value, p_player: playerId.value });
    return r.ok ? json({ ok: true, email: email.value, playerId: playerId.value }) : r.res;
  });
}

/** DELETE { email }: that account loses access on its next request. */
export async function DELETE(req: NextRequest) {
  return withUser(req, { write: true, body: true }, async (db) => {
    const body = await readJson(req);
    if (!body.ok) return body.res;
    const email = parseEmail(isObj(body.body) ? body.body.email : undefined);
    if (!email.ok) return json({ error: email.error }, 400);
    const r = await rpc(db, "ql_admin_unlink_email", { p_email: email.value });
    return r.ok ? json({ ok: true }) : r.res;
  });
}

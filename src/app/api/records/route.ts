import type { NextRequest } from "next/server";
import { parseScoreParts } from "@/lib/score";
import { json, readJson, rpc, withUser } from "@/lib/server/guard";
import { isObj, parseRecord, parseUnmark } from "@/lib/server/validate";

/** POST { op: "mark", record } | { op: "unmark", record|{playerId,gameId,day[,at]} } */
export async function POST(req: NextRequest) {
  return withUser(req, { write: true, body: true }, async (db) => {
    const body = await readJson(req);
    if (!body.ok) return body.res;
    const b = body.body;
    if (!isObj(b) || (b.op !== "mark" && b.op !== "unmark")) return json({ error: 'op must be "mark" or "unmark"' }, 400);

    if (b.op === "mark") {
      const rec = parseRecord(b.record);
      if (!rec.ok) return json({ error: rec.error }, 400);
      const { playerId, gameId, day, at, score, puzzleNumber, shareText } = rec.value;
      // Numeric form for the leaderboard, derived here so a client can't send its own.
      const parts = parseScoreParts(gameId, score);
      const r = await rpc(db, "ql_mark", {
        p_player: playerId,
        p_game: gameId,
        p_day: day,
        p_at: at,
        p_score: score ?? null,
        p_score_kind: parts?.kind ?? null,
        p_score_value: parts?.value ?? null,
        p_score_max: parts?.max ?? null,
        p_puzzle_number: puzzleNumber ?? null,
        p_share_text: shareText ?? null,
      });
      return r.ok ? json({ ok: true, applied: r.data === true }) : r.res;
    }

    const target = parseUnmark(isObj(b.record) ? b.record : b);
    if (!target.ok) return json({ error: target.error }, 400);
    const { playerId, gameId, day, at } = target.value;
    const r = await rpc(db, "ql_unmark", { p_player: playerId, p_game: gameId, p_day: day, p_at: at });
    return r.ok ? json({ ok: true, applied: r.data === true }) : r.res;
  });
}

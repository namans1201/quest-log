// Local mode computes the leaderboard in the browser; it has to agree with ql_leaderboard in the database.
import "./score-loader.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { day, setup } from "./db-setup.mjs";

const lb = await import("../src/lib/leaderboard.ts");
const { parseScoreParts } = await import("../src/lib/score.ts");

const PLAYERS = [
  { id: "ana", name: "Ana", avatar: "crab", color: "#F5584B" },
  { id: "ben", name: "Ben", avatar: "crab", color: "#F5584B" },
  { id: "cy", name: "Cy", avatar: "fish", color: "#2ED8B0" }, // never plays
];

/** A fixed pseudo-random history: gaps, big days, failed tries, times, unpasted marks. */
function history() {
  let seed = 7;
  const next = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const games = {
    "nyt-wordle": () => ["1/6", "3/6", "4/6", "X/6"][next(4)],
    "nyt-mini": () => `0:${String(10 + next(50)).padStart(2, "0")}`,
    krillion: () => String(100 + next(600)),
    historicale: () => `${next(101)}%`,
    songless: () => ["4", "0.1", "2.5"][next(3)],
    contexto: () => String(1 + next(80)),
    worldle: () => undefined,
    flagle: () => "not a score",
  };
  const records = [];
  for (const p of ["ana", "ben"]) {
    for (let d = -40; d <= 1; d++) {
      if (next(5) === 0) continue; // a missed day breaks the streak
      for (const [gameId, make] of Object.entries(games)) {
        if (next(3) === 0) continue;
        const score = make();
        const pasted = next(4) !== 0;
        records.push({ playerId: p, gameId, day: day(d), at: 1000, score, ...(pasted && { shareText: "pasted" }) });
      }
    }
  }
  return records;
}

test("computeLeaderboard matches ql_leaderboard", async () => {
  const { db, as, boss } = await setup();
  await as(boss, "select ql_admin_add_player($1,$2,$3,$4)", ["cy", "Cy", "fish", "#2ED8B0"]);
  const records = history();
  for (const r of records) {
    const p = parseScoreParts(r.gameId, r.score);
    await as(boss, "select ql_mark($1,$2,$3::date,$4,$5,$6,$7,$8,null,$9)", [
      r.playerId, r.gameId, r.day, r.at, r.score ?? null, p?.kind ?? null, p?.value ?? null, p?.max ?? null, r.shareText ?? null,
    ]);
  }
  // the database also has the admin's own player, which the local list doesn't
  await db.query("delete from public.ql_players where id not in ('ana','ben','cy')");
  for (const today of [day(-1), day(0), day(1)]) {
    const [{ v }] = await as(boss, "select ql_leaderboard($1::date) v", [today]);
    const mine = lb.computeLeaderboard(PLAYERS, records, today);
    const sorted = (board) => ({
      ...board,
      players: [...board.players].sort((a, b) => a.playerId.localeCompare(b.playerId)),
      games: [...board.games].sort((a, b) => `${a.gameId}|${a.playerId}`.localeCompare(`${b.gameId}|${b.playerId}`)),
    });
    assert.deepEqual(sorted(JSON.parse(JSON.stringify(mine))), sorted(v), today);
  }
});

test("ties share a rank, champions, game direction", () => {
  const rec = (playerId, d, score, gameId = "nyt-wordle") => ({ playerId, gameId, day: d, at: 1, score, shareText: "x" });
  const board = lb.computeLeaderboard(PLAYERS, [rec("ana", "2026-12-21", "X/6"), rec("ben", "2026-12-21", "4/6")], "2026-12-22");
  assert.deepEqual(lb.rankByPoints(board.players, "all").map((r) => [r.rank, r.item.playerId]), [[1, "ana"], [1, "ben"], [3, "cy"]]);
  assert.deepEqual([...lb.yesterdayChampions(board.players)], ["ana", "ben"]);
  assert.deepEqual([...lb.yesterdayChampions(lb.computeLeaderboard(PLAYERS, [], "2026-12-22").players)], []);
  // lower is better; the failed try counts as 7
  assert.deepEqual(lb.rankGame(board, "nyt-wordle", "week", "low").map((r) => [r.item.player.playerId, r.item.value]), [["ben", 4], ["ana", 7]]);
  assert.deepEqual(lb.rankGame(board, "nyt-wordle", "today", "low"), []);
  assert.equal(lb.weekStart("2026-12-27"), "2026-12-21"); // Sunday belongs to the week that began on Monday
  assert.equal(lb.formatValue(83.4, "time"), "1:23");
});

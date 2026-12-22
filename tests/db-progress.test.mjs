import { test } from "node:test";
import assert from "node:assert/strict";
import { day, denied, setup } from "./db-setup.mjs";

test("make_admin can create the admin's own player, once", async () => {
  const t = await setup();
  await t.db.query("select private.make_admin('naman@example.com', 'Naman')");
  await t.db.query("select private.make_admin('naman@example.com', 'Naman')");
  const s = await t.state(t.g("naman@example.com"));
  assert.equal(s.me.isAdmin, true);
  assert.deepEqual(s.players.filter((p) => p.id === s.me.playerId).map((p) => p.name), ["Naman"]);
});

test("leaderboard: points, streaks, per-game averages, members only", async () => {
  const t = await setup();
  const board = async (who) => (await t.as(who, "select ql_leaderboard(current_date) b"))[0].b;
  await denied(board(t.stranger), "QL401");
  const mark = (who, p, d, game, kind, value, max, share = "x") =>
    t.as(who, "select ql_mark($1,$2,$3::date,1,'s',$4,$5,$6,null,$7)", [p, game, day(d), kind, value, max, share]);
  // Ana: 5 clears today, 1 yesterday, 1 the day before, plus an older separate day
  for (const g of ["a", "b", "c", "d"]) await mark(t.ana, "ana", 0, g, null, null, null, null);
  await mark(t.ana, "ana", 0, "nyt-wordle", "fraction", 3, 6);
  await mark(t.ana, "ana", -1, "nyt-wordle", "fraction", null, 6); // X/6
  await mark(t.ana, "ana", -2, "a", null, null, null, null);
  await mark(t.ana, "ana", -10, "a", null, null, null, null);
  await mark(t.ben, "ben", -1, "a", null, null, null, null);
  const b = await board(t.ben);
  const ana = b.players.find((p) => p.playerId === "ana"), ben = b.players.find((p) => p.playerId === "ben");
  assert.deepEqual(ana.today, { clears: 5, points: 50 + 20 + 5 });
  assert.equal(ana.yesterday, 15);
  assert.deepEqual(ana.all, { clears: 8, points: 75 + 15 + 10 + 10 });
  assert.deepEqual([ana.streak, ana.bestStreak, ben.streak, ben.today.points], [3, 3, 1, 0]);
  assert.equal(b.games.length, 1, "✓-only clears have no score to rank");
  assert.deepEqual([b.games[0].all.plays, Number(b.games[0].all.value), Number(b.games[0].today.value)], [2, 5, 3]);
});

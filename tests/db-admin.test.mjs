import { test } from "node:test";
import assert from "node:assert/strict";
import { day, denied, setup } from "./db-setup.mjs";

test("several emails per player, one player per email, instant removal", async () => {
  const t = await setup();
  await t.as(t.boss, "select ql_admin_link_email(' Ana.Work@Example.com ','ana')");
  assert.equal((await t.state(t.g("ana.work@example.com"))).me.playerId, "ana");
  await denied(t.as(t.boss, "select ql_admin_link_email('ana@example.com','ben')"), "QL409");
  await t.as(t.boss, "select ql_admin_unlink_email('ana@example.com')");
  assert.equal((await t.state(t.ana)).me.member, false);
  await denied(t.mark(t.ana, "ana"), "QL401");
});

test("removing a player removes their history and access but never locks the admin out", async () => {
  const t = await setup();
  await t.as(t.boss, "select ql_admin_link_email('boss@example.com','ana')");
  await t.mark(t.ana, "ana");
  await t.as(t.boss, "select ql_admin_remove_player('ana')");
  assert.equal((await t.state(t.ana)).me.member, false);
  const s = await t.state(t.boss);
  assert.deepEqual([s.me.isAdmin, s.me.playerId, s.records.length], [true, null, 0]);
  await t.as(t.boss, "select ql_admin_unlink_email('boss@example.com')");
  assert.equal((await t.state(t.boss)).me.isAdmin, true);
});

test("last write wins, future and ancient days are refused, clocks are clamped", async () => {
  const t = await setup();
  assert.equal(await t.mark(t.ana, "ana", 2000), true);
  assert.equal(await t.mark(t.ana, "ana", 1000), false);
  assert.equal((await t.as(t.ana, "select ql_unmark('ana','nyt-wordle',current_date,1999) ok"))[0].ok, false);
  assert.equal((await t.as(t.ana, "select ql_unmark('ana','nyt-wordle',current_date,2000) ok"))[0].ok, true);
  await denied(t.mark(t.ana, "ana", 1, "2999-12-31"), "QL400");
  await denied(t.mark(t.ana, "ana", 1, day(-90)), "QL400");
  await t.mark(t.ana, "ana", 9e15);
  assert.ok((await t.state(t.ana)).records[0].at <= Date.now() + 11 * 60_000);
});

test("the revision only moves when something changed", async () => {
  const t = await setup();
  const { rev } = await t.state(t.ana);
  assert.deepEqual(Object.keys(await t.state(t.ana, rev)).sort(), ["me", "rev", "unchanged"]);
  await t.mark(t.ben, "ben");
  assert.equal((await t.state(t.ana, rev)).records.length, 1);
});

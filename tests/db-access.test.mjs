import { test } from "node:test";
import assert from "node:assert/strict";
import { day, denied, setup } from "./db-setup.mjs";

test("a player reads the household and writes only their own progress", async () => {
  const t = await setup();
  assert.equal(await t.mark(t.ana, "ana"), true);
  await denied(t.mark(t.ana, "ben"), "QL403");
  await denied(t.as(t.ana, "select ql_unmark('ben','nyt-wordle',current_date,9e12::bigint)"), "QL403");
  await denied(t.as(t.ana, "select ql_set_favorites('ben','{globle}')"), "QL403");
  const s = await t.state(t.ben);
  assert.deepEqual(s.me, { email: "ben@example.com", member: true, isAdmin: false, playerId: "ben" });
  assert.equal(s.players.length, 2);
  assert.equal(s.records[0].day, day(0));
  assert.equal(s.members, undefined, "emails are for the admin only");
});

test("strangers, anonymous visitors and non-Google logins get nothing", async () => {
  const t = await setup();
  const fakes = [t.stranger, {}, { email: "boss@example.com", app_metadata: { providers: ["email"] } },
    { email: "boss@example.com", user_metadata: { providers: ["google"] } }, t.g("boss@example.com", { is_anonymous: true })];
  for (const who of fakes) {
    const s = await t.state(who);
    assert.equal(s.me.member, false);
    assert.equal(s.players, undefined);
    await denied(t.mark(who, "ana"), "QL401");
    await denied(t.as(who, "select ql_admin_link_email('who@example.com','ana')"), "QL403");
  }
  await denied(t.as(t.boss, "select ql_state()", [], "anon"), "42501");
  assert.equal((await t.as({}, "select ql_keepalive() k", [], "anon"))[0].k, true);
});

test("tables and internals can't be reached directly, even by the admin's login", async () => {
  const t = await setup();
  for (const table of ["ql_players", "ql_members", "ql_records", "ql_favorites"])
    for (const role of ["anon", "authenticated"]) {
      await denied(t.as(t.boss, `select * from public.${table}`, [], role), "42501");
      await denied(t.as(t.boss, `delete from public.${table}`, [], role), "42501");
    }
  await denied(t.as(t.ana, "select private.make_admin('ana@example.com')"), "42501");
  await denied(t.as(t.ana, "select * from private.ql_meta"), "42501");
});

test("only the admin manages players", async () => {
  const t = await setup();
  for (const sql of ["select ql_admin_add_player('x','X','crab','#000000')", "select ql_admin_update_player('ana','Me')",
    "select ql_admin_remove_player('ben')", "select ql_admin_link_email('b@b.co','ana')", "select ql_admin_unlink_email('ben@example.com')"])
    await denied(t.as(t.ana, sql), "QL403");
  await t.as(t.boss, "select ql_admin_update_player('ana','Anya')");
  assert.equal((await t.state(t.boss)).players[0].name, "Anya");
  assert.equal((await t.state(t.boss)).members.length, 3);
  await denied(t.as(t.boss, "select ql_admin_add_player('ana','X','crab','#000000')"), "QL409");
  for (let i = 0; i < 14; i++) await t.as(t.boss, "select ql_admin_add_player($1,'P','crab','#000000')", [`p${i}`]);
  await denied(t.as(t.boss, "select ql_admin_add_player('over','P','crab','#000000')"), "QL422");
});

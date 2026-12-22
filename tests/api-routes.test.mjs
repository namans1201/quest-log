// The real route handlers and proxy, signed in through the fake Supabase with a cookie jar.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import "./server-loader.mjs";
import { day } from "./db-setup.mjs";
import { startFakeSupabase } from "./fake-supabase.mjs";

const fake = await startFakeSupabase(0);
after(() => fake.close());
process.env.SUPABASE_URL = fake.url;
process.env.SUPABASE_PUBLISHABLE_KEY = "test";

const { NextRequest } = (await import("next/server.js")).default;
const route = (p) => import(`../src/app/${p}/route.ts`);
const [config, state, records, favorites, players, player, members, leaderboard, login, callback, signout, keepalive] = await Promise.all(
  ["api/config", "api/state", "api/records", "api/favorites", "api/admin/players", "api/admin/players/[id]", "api/admin/members",
    "api/leaderboard", "auth/login", "auth/callback", "auth/signout", "api/cron/keepalive"].map(route),
);
const { proxy } = await import("../src/proxy.ts");

const APP = "http://app.test";

/** One browser. */
function browser() {
  const jar = new Map();
  const send = async (handler, path, { method = "GET", body, headers = {}, ctx } = {}) => {
    const h = new Headers({ host: "app.test", ...headers });
    if (jar.size) h.set("cookie", [...jar].map(([k, v]) => `${k}=${v}`).join("; "));
    if (body !== undefined && !h.has("content-type")) h.set("content-type", "application/json");
    const res = await handler(new NextRequest(APP + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }), ctx);
    const cookies = res.headers.getSetCookie();
    for (const c of cookies) {
      const [pair] = c.split(";");
      const name = pair.slice(0, pair.indexOf("="));
      const value = pair.slice(name.length + 1);
      if (value) jar.set(name, value);
      else jar.delete(name);
    }
    const text = await res.text();
    return { status: res.status, headers: res.headers, cookies, body: text.startsWith("{") ? JSON.parse(text) : text };
  };
  const signIn = async (email, next = "/board") => {
    const start = await send(login.GET, `/auth/login?next=${encodeURIComponent(next)}`);
    const google = new URL(start.headers.get("location"));
    const page = await (await fetch(google)).text();
    const href = [...page.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].find((m) => m[2] === email)[1].replaceAll("&amp;", "&");
    const back = new URL(href);
    const done = await send(callback.GET, back.pathname + back.search);
    return { start, google, done };
  };
  return { jar, send, signIn };
}

const mark = (playerId, extra = {}) => ({ op: "mark", record: { playerId, gameId: "nyt-wordle", day: day(0), at: Date.now(), score: "3/6", shareText: "Wordle 3/6", ...extra } });

test("sign-in asks for the account chooser and returns to the requested page", async () => {
  const b = browser();
  const { start, google, done } = await b.signIn("ana@example.com", "/leaderboard?x=1");
  assert.equal(start.status, 303);
  assert.equal(google.searchParams.get("prompt"), "select_account");
  assert.equal(google.searchParams.get("provider"), "google");
  assert.equal(google.searchParams.get("redirect_to"), `${APP}/auth/callback`);
  assert.equal(google.searchParams.get("code_challenge_method"), "s256");
  for (const c of start.cookies) assert.match(c, /HttpOnly.*SameSite=lax|SameSite=lax.*HttpOnly/i);
  assert.equal(done.headers.get("location"), `${APP}/leaderboard?x=1`);
  const session = done.cookies.filter((c) => /^sb-.*auth-token(\.\d)?=base64-/.test(c));
  assert.ok(session.length);
  for (const c of session) assert.match(c, /HttpOnly.*SameSite=lax|SameSite=lax.*HttpOnly/i);
  assert.equal(b.jar.has("ql_next"), false);
});

test("an unsafe next and a bad code go nowhere dangerous", async () => {
  const b = browser();
  const { done } = await b.signIn("ana@example.com", "/\t/evil.com");
  assert.equal(done.headers.get("location"), `${APP}/`);
  const bad = await browser().send(callback.GET, "/auth/callback?code=nope");
  assert.equal(bad.headers.get("location"), `${APP}/?signin=failed`);
});

test("signed out: 401 everywhere, and private pages redirect", async () => {
  const b = browser();
  const calls = [
    [state.GET, "/api/state"],
    [leaderboard.GET, `/api/leaderboard?today=${day(0)}`],
    [records.POST, "/api/records", { method: "POST", body: mark("ana") }],
    [favorites.PUT, "/api/favorites", { method: "PUT", body: { playerId: "ana", gameIds: [] } }],
    [members.POST, "/api/admin/members", { method: "POST", body: { email: "x@y.co", playerId: "ana" } }],
  ];
  for (const [h, path, opts] of calls) {
    const r = await b.send(h, path, opts);
    assert.deepEqual([r.status, r.body], [401, { error: "signed_out" }], path);
    assert.match(r.headers.get("cache-control"), /no-store/);
  }
  const r = await b.send(proxy, "/board?tab=1");
  assert.equal(r.status, 307);
  assert.equal(r.headers.get("location"), `${APP}/?next=%2Fboard%3Ftab%3D1`);
  assert.deepEqual((await b.send(config.GET, "/api/config")).body, { mode: "sync" });
});

test("a player writes only their own progress and can't use admin routes", async () => {
  const b = browser();
  await b.signIn("ana@example.com");
  assert.equal((await b.send(proxy, "/board")).status, 200);
  assert.deepEqual((await b.send(records.POST, "/api/records", { method: "POST", body: mark("ana") })).body, { ok: true, applied: true });
  const other = await b.send(records.POST, "/api/records", { method: "POST", body: mark("ben") });
  assert.deepEqual([other.status, other.body], [403, { error: "not_your_player" }]);
  const fav = await b.send(favorites.PUT, "/api/favorites", { method: "PUT", body: { playerId: "ben", gameIds: [] } });
  assert.equal(fav.status, 403);
  const admin = [
    [players.POST, "/api/admin/players", { method: "POST", body: { name: "Cy", avatar: "crab", color: "#112233" } }],
    [player.PATCH, "/api/admin/players/ben", { method: "PATCH", body: { name: "Zed" }, ctx: { params: Promise.resolve({ id: "ben" }) } }],
    [player.DELETE, "/api/admin/players/ben", { method: "DELETE", ctx: { params: Promise.resolve({ id: "ben" }) } }],
    [members.POST, "/api/admin/members", { method: "POST", body: { email: "x@y.co", playerId: "ana" } }],
    [members.DELETE, "/api/admin/members", { method: "DELETE", body: { email: "ben@example.com" } }],
  ];
  for (const [h, path, opts] of admin) {
    const r = await b.send(h, path, opts);
    assert.deepEqual([r.status, r.body], [403, { error: "admin_only" }], `${opts.method} ${path}`);
  }
  const s = (await b.send(state.GET, "/api/state")).body;
  assert.equal(s.me.playerId, "ana");
  assert.equal(s.members, undefined);
  assert.equal(typeof s.serverTime, "number");
  assert.equal((await b.send(state.GET, `/api/state?rev=${s.rev}`)).body.unchanged, true);
  const board = (await b.send(leaderboard.GET, `/api/leaderboard?today=${day(0)}`)).body;
  assert.equal(board.players.find((p) => p.playerId === "ana").today.points, 10);
  assert.deepEqual(board.games[0].today, { score: "3/6", value: 3 });
});

test("cross-site and non-JSON writes are refused", async () => {
  const b = browser();
  await b.signIn("ana@example.com");
  const foreign = await b.send(records.POST, "/api/records", { method: "POST", body: mark("ana"), headers: { origin: "https://evil.com" } });
  assert.deepEqual([foreign.status, foreign.body], [403, { error: "bad_origin" }]);
  assert.equal((await b.send(signout.POST, "/auth/signout", { method: "POST", headers: { origin: "null" } })).status, 403);
  const text = await b.send(records.POST, "/api/records", { method: "POST", body: mark("ana"), headers: { "content-type": "text/plain" } });
  assert.equal(text.status, 415);
  const same = await b.send(records.POST, "/api/records", { method: "POST", body: mark("ana"), headers: { origin: APP } });
  assert.equal(same.status, 200);
});

test("a stranger gets only `me`", async () => {
  const b = browser();
  await b.signIn("stranger@example.com");
  const s = (await b.send(state.GET, "/api/state")).body;
  assert.deepEqual(Object.keys(s).sort(), ["me", "serverTime"]);
  assert.equal(s.me.member, false);
  const w = await b.send(records.POST, "/api/records", { method: "POST", body: mark("ana") });
  assert.deepEqual([w.status, w.body], [403, { error: "not_a_member" }]);
  assert.equal((await b.send(leaderboard.GET, `/api/leaderboard?today=${day(0)}`)).status, 403);
});

test("the admin manages players and emails; unlinking cuts access at once", async () => {
  const boss = browser();
  await boss.signIn("boss@example.com");
  const add = await boss.send(players.POST, "/api/admin/players", { method: "POST", body: { id: "cy", name: "Cy", avatar: "crab", color: "#aabbcc" } });
  assert.deepEqual([add.status, add.body.player.color], [201, "#AABBCC"]);
  const again = await boss.send(players.POST, "/api/admin/players", { method: "POST", body: { id: "cy", name: "Cy", avatar: "crab", color: "#aabbcc" } });
  assert.deepEqual([again.status, again.body], [409, { error: "player_exists" }]);
  const ctx = (id) => ({ params: Promise.resolve({ id }) });
  assert.equal((await boss.send(player.PATCH, "/api/admin/players/cy", { method: "PATCH", body: { name: "Cyd" }, ctx: ctx("cy") })).status, 200);
  const taken = await boss.send(members.POST, "/api/admin/members", { method: "POST", body: { email: " ANA@example.com", playerId: "cy" } });
  assert.deepEqual([taken.status, taken.body], [409, { error: "email_in_use" }]);
  assert.equal((await boss.send(player.DELETE, "/api/admin/players/cy", { method: "DELETE", ctx: ctx("cy") })).status, 200);
  assert.equal((await boss.send(player.DELETE, "/api/admin/players/cy", { method: "DELETE", ctx: ctx("cy") })).status, 404);

  const ana = browser();
  await ana.signIn("ana@example.com");
  assert.equal((await ana.send(state.GET, "/api/state")).body.me.playerId, "ana");
  assert.equal((await boss.send(members.DELETE, "/api/admin/members", { method: "DELETE", body: { email: "ana@example.com" } })).status, 200);
  assert.equal((await ana.send(state.GET, "/api/state")).body.me.member, false);
  assert.equal((await ana.send(records.POST, "/api/records", { method: "POST", body: mark("ana") })).status, 403);
  await boss.send(members.POST, "/api/admin/members", { method: "POST", body: { email: "ana@example.com", playerId: "ana" } });
});

/** Make the stored session look expired, which is what forces a refresh. */
function expire(jar) {
  const name = [...jar.keys()].find((n) => /auth-token$/.test(n));
  const session = JSON.parse(Buffer.from(jar.get(name).slice("base64-".length), "base64url"));
  session.expires_at = Math.floor(Date.now() / 1000) - 10;
  jar.set(name, `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`);
  return { name, before: jar.get(name) };
}

test("an expired access token is refreshed, by the API and by the proxy", async () => {
  const b = browser();
  await b.signIn("ana@example.com");
  for (const [handler, path] of [[state.GET, "/api/state"], [proxy, "/board"]]) {
    const { name, before } = expire(b.jar);
    const r = await b.send(handler, path);
    assert.equal(r.status, 200, path);
    assert.notEqual(b.jar.get(name), before);
    assert.match(r.headers.get("cache-control"), /no-store/);
  }
});

test("losing a refresh race does not wipe the cookies; a tampered token is refused", async () => {
  const b = browser();
  await b.signIn("ana@example.com");
  expire(b.jar);
  const stale = new Map(b.jar);
  await b.send(state.GET, "/api/state"); // the winner spends the refresh token
  const loser = browser();
  for (const [k, v] of stale) loser.jar.set(k, v);
  const r = await loser.send(state.GET, "/api/state");
  assert.equal(r.status, 401);
  assert.equal(r.cookies.filter((c) => /auth-token=/.test(c)).length, 0);

  const name = [...b.jar.keys()].find((n) => /auth-token$/.test(n));
  const session = JSON.parse(Buffer.from(b.jar.get(name).slice(7), "base64url"));
  const [h, p, sig] = session.access_token.split(".");
  const claims = { ...JSON.parse(Buffer.from(p, "base64url")), email: "boss@example.com" };
  session.access_token = `${h}.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.${sig}`;
  b.jar.set(name, `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`);
  assert.equal((await b.send(state.GET, "/api/state")).status, 401);
});

test("sign-out clears the session", async () => {
  const b = browser();
  await b.signIn("ana@example.com");
  const out = await b.send(signout.POST, "/auth/signout", { method: "POST", headers: { origin: APP } });
  assert.equal(out.status, 204);
  assert.deepEqual([...b.jar.keys()], []);
  assert.equal((await b.send(state.GET, "/api/state")).status, 401);
});

test("keep-alive: secret checked, required in production", async () => {
  const b = browser();
  process.env.CRON_SECRET = "s3cret";
  assert.equal((await b.send(keepalive.GET, "/api/cron/keepalive")).status, 401);
  const ok = await b.send(keepalive.GET, "/api/cron/keepalive", { headers: { authorization: "Bearer s3cret" } });
  assert.deepEqual([ok.status, ok.body], [200, { ok: true }]);
  delete process.env.CRON_SECRET;
  process.env.NODE_ENV = "production";
  assert.equal((await b.send(keepalive.GET, "/api/cron/keepalive")).status, 401);
  delete process.env.NODE_ENV;
});

test("local mode and half-configured mode", async () => {
  const b = browser();
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_PUBLISHABLE_KEY;
  assert.deepEqual((await b.send(config.GET, "/api/config")).body, { mode: "local" });
  assert.equal((await b.send(state.GET, "/api/state")).status, 501);
  assert.equal((await b.send(proxy, "/board")).status, 200);
  process.env.SUPABASE_URL = fake.url;
  for (const [h, path] of [[config.GET, "/api/config"], [state.GET, "/api/state"]]) {
    const r = await b.send(h, path);
    assert.deepEqual([r.status, r.body], [500, { error: "server_misconfigured" }]);
  }
});

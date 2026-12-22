// The pure parts of sync, plus the real store against a tiny in-memory server (no browser, no new dependencies).
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve as path } from "node:path";

const src = pathToFileURL(path(import.meta.dirname, "../src") + "/").href;
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith("@/")) return next(`${src}${spec.slice(2)}.ts`, ctx);
    if (/^\.\.?\//.test(spec) && ctx.parentURL?.startsWith(src) && !/\.\w+$/.test(spec)) return next(`${spec}.ts`, ctx);
    return next(spec, ctx);
  },
});

const merge = await import("../src/lib/sync-merge.ts");

test("identity change: only a different person counts", () => {
  assert.equal(merge.identityChanged(null, "ana@example.com"), false);
  assert.equal(merge.identityChanged("ana@example.com", "Ana@Example.com"), false);
  assert.equal(merge.identityChanged("ana@example.com", "ben@example.com"), true);
  assert.equal(merge.identityChanged("ana@example.com", null), true);
});

test("tolerant parsing drops null, malformed and duplicate entries", () => {
  const players = merge.cleanPlayers([null, 3, { id: "a", name: "A" }, { id: "a", name: "Again" }, { name: "no id" }]);
  assert.deepEqual(players.map((p) => p.name), ["A"]);
  assert.equal(merge.cleanPlayers("junk").length, 0);
  assert.equal(merge.cleanRecords([null, {}, { playerId: "a", gameId: "g", day: "2026-01-01", at: 1 }]).length, 1);
  assert.equal(merge.cleanOutbox([null, { op: null }, { op: { kind: "mark" } }, { op: { kind: "removePlayer", id: "a" } }]).length, 1);
  assert.deepEqual(merge.cleanLineups({ a: ["x"], b: null, c: [1] }), { a: ["x"] });
});

/* ── the real store ── */
const day = new Date().toISOString().slice(0, 10);
const people = {
  "ana@example.com": { email: "ana@example.com", member: true, isAdmin: false, playerId: "ana" },
  "ben@example.com": { email: "ben@example.com", member: true, isAdmin: false, playerId: "ben" },
};
const players = ["ana", "ben"].map((id) => ({ id, name: id, avatar: "diver", color: "#85CED1" }));
let signedIn = "ana@example.com";
let recordsDown = false;
const sent = [];
const storage = new Map();

globalThis.window = {
  localStorage: {
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
  },
};
globalThis.fetch = async (url, init) => {
  const reply = (status, body) => ({ status, json: async () => body });
  if (url === "/api/config") return reply(200, { mode: "sync" });
  if (url.startsWith("/api/state")) {
    if (!signedIn) return reply(401, { error: "signed_out" });
    return reply(200, { me: people[signedIn], rev: 1, players, favorites: {}, records: [] });
  }
  if (url === "/auth/signout") {
    signedIn = null;
    return reply(204, null);
  }
  if (url === "/api/records") {
    if (recordsDown) return reply(503, {});
    sent.push({ as: signedIn, ...JSON.parse(init.body) });
    return reply(200, {});
  }
  return reply(404, {});
};

const { actions } = await import("../src/lib/store.ts");
const data = () => JSON.parse(actions.exportJSON());
const cache = () => JSON.parse(storage.get("questlog:v1") ?? "null");
const mark = (playerId, gameId) => actions.markPlayed({ playerId, gameId, day, at: Date.now() });

test("sync mode: you are your own player and no default players appear", async () => {
  await actions.syncNow();
  assert.equal(data().currentPlayerId, "ana");
  assert.deepEqual(data().players.map((p) => p.id), ["ana", "ben"]);
  actions.choosePlayer("ben");
  assert.equal(data().currentPlayerId, "ana");
});

test("unsent changes survive being signed out, and are never sent as someone else", async () => {
  recordsDown = true;
  mark("ana", "wordle");
  await actions.confirmSync();
  signedIn = null;
  await actions.syncNow();
  assert.equal(data().currentPlayerId, null);
  assert.equal(cache().outbox.length, 1);

  recordsDown = false;
  signedIn = "ben@example.com";
  await actions.syncNow();
  await actions.confirmSync();
  assert.equal(sent.length, 0);
  assert.equal(data().currentPlayerId, "ben");
  assert.equal(data().records.length, 0);
  assert.equal(cache().outbox.length, 0);
});

test("sign out pushes waiting changes first, then clears the cache", async () => {
  storage.set("questlog:theme", "night");
  mark("ben", "wordle");
  await actions.signOut();
  assert.deepEqual(sent.map((s) => s.as), ["ben@example.com"]);
  assert.equal(storage.has("questlog:v1"), false);
  assert.equal(storage.get("questlog:theme"), "night");
  assert.equal(data().players.length, 0);
});

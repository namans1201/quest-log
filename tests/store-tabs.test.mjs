// Two tabs of the app sharing one localStorage: two copies of the real store, with browser events delivered by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve as path } from "node:path";

const src = pathToFileURL(path(import.meta.dirname, "../src") + "/").href;
// Just enough of React for useStore() to subscribe outside a component.
const react = "data:text/javascript,export const useSyncExternalStore = (sub, get) => (sub(() => {}), get());";
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === "react") return { url: react, shortCircuit: true };
    if (spec.startsWith("@/")) return next(`${src}${spec.slice(2)}.ts`, ctx);
    if (/^\.\.?\//.test(spec) && ctx.parentURL?.startsWith(src) && !/\.\w+$/.test(spec)) return next(`${spec}.ts`, ctx);
    return next(spec, ctx);
  },
});

const KEY = "questlog:v1";
const day = new Date().toISOString().slice(0, 10);
const storage = new Map();
let down = false;
let serverRecords = [];
let rev = 1;
let opening = null;
globalThis.window = {
  localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
  addEventListener: (name, fn) => ((opening[name] ??= []).push(fn)),
  setInterval: () => 0,
  setTimeout: () => 0,
};
globalThis.document = { visibilityState: "visible", addEventListener() {} };
globalThis.fetch = async (url, init) => {
  const reply = (status, body) => ({ status, json: async () => body });
  if (down) throw new TypeError("network down");
  if (url === "/api/config") return reply(200, { mode: "sync" });
  if (url.startsWith("/api/state")) {
    const me = { email: "ana@example.com", member: true, isAdmin: false, playerId: "ana" };
    if (url.endsWith(`rev=${rev}`)) return reply(200, { me, rev, unchanged: true });
    return reply(200, { me, rev, players: [{ id: "ana", name: "Ana", avatar: "diver", color: "#85CED1" }], favorites: {}, records: serverRecords });
  }
  const { op, record } = JSON.parse(init.body);
  serverRecords = serverRecords.filter((r) => r.gameId !== record.gameId);
  if (op === "mark") serverRecords.push(record);
  rev++;
  return reply(200, { ok: true });
};

async function openTab(name) {
  const events = (opening = {});
  const { actions, useStore: subscribe } = await import(`../src/lib/store.ts?tab=${name}`);
  subscribe((s) => s);
  await actions.syncNow();
  return {
    actions,
    games: () => JSON.parse(actions.exportJSON()).records.map((r) => r.gameId).sort(),
    otherTabSaved: () => events.storage.forEach((fn) => fn({ key: KEY })),
  };
}
const cache = () => JSON.parse(storage.get(KEY));
const mark = (tab, gameId) => tab.actions.markPlayed({ playerId: "ana", gameId, day, at: Date.now() });

test("a second tab never overwrites changes the first one could not send yet", async () => {
  const one = await openTab("1");
  const two = await openTab("2");

  down = true;
  mark(one, "globle");
  await one.actions.confirmSync();
  assert.equal(cache().outbox.length, 1);

  two.otherTabSaved();
  await two.actions.syncNow(); // fails, and saves its own copy
  assert.deepEqual(cache().outbox.map((i) => i.op.record.gameId), ["globle"]);
  assert.deepEqual(two.games(), ["globle"]);

  // The first tab is closed; the second one delivers its change when the connection returns.
  mark(two, "wordle");
  down = false;
  await two.actions.syncNow();
  await two.actions.confirmSync();
  assert.deepEqual(serverRecords.map((r) => r.gameId).sort(), ["globle", "wordle"]);
  assert.equal(cache().outbox.length, 0);

  // Back in the first tab: nothing is lost or sent twice.
  const before = rev;
  one.otherTabSaved();
  await one.actions.syncNow();
  await one.actions.confirmSync();
  assert.deepEqual(one.games(), ["globle", "wordle"]);
  assert.equal(rev, before);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// the app's relative imports have no extension
registerHooks({
  resolve: (spec, ctx, next) => next(/^\.\.?\/[^.]+$/.test(spec) && ctx.parentURL?.endsWith(".ts") ? `${spec}.ts` : spec, ctx),
});
const { gameStreak } = await import("../src/lib/stats.ts");
const { numberingTrust, pasteDay } = await import("../src/components/board/pasteDay.ts");

const recs = (...days) => days.map((day) => ({ playerId: "p", gameId: "g", day, at: 0 }));

test("daily streak ends today or yesterday", () => {
  const r = recs("2026-12-20", "2026-12-21", "2026-12-22");
  assert.equal(gameStreak(r, "p", "g", "2026-12-22"), 3);
  assert.equal(gameStreak(r, "p", "g", "2026-12-23"), 3);
  assert.equal(gameStreak(r, "p", "g", "2026-12-24"), 0);
});

test("weekly streak counts weeks, across a month boundary", () => {
  const r = recs("2026-11-26", "2026-12-03", "2026-12-10");
  assert.equal(gameStreak(r, "p", "g", "2026-12-10", 7), 3);
  assert.equal(gameStreak(r, "p", "g", "2026-12-17", 7), 3);
  assert.equal(gameStreak(r, "p", "g", "2026-12-24", 7), 0);
});

const verdict = (diff, trust, loggedOn) => pasteDay({ diff, trust, loggedOn, today: "2026-12-22" });

test("paste day: checked games count only for their own day", () => {
  assert.deepEqual(verdict(0, "exact"), { kind: "today" });
  assert.deepEqual(verdict(null, "exact"), { kind: "today" });
  assert.deepEqual(verdict(-1, "exact"), { kind: "past", daysAgo: 1 });
  assert.deepEqual(verdict(-7, "exact"), { kind: "past", daysAgo: 7 });
  assert.deepEqual(verdict(-8, "exact"), { kind: "other" });
  assert.deepEqual(verdict(1, "exact"), { kind: "other" });
});

test("paste day: uncertain numbering never refuses the current puzzle", () => {
  for (const d of [-1, 0, 1]) assert.deepEqual(verdict(d, "loose"), { kind: "today" });
  assert.deepEqual(verdict(-2, "loose"), { kind: "other" });
  for (const d of [-40, 3]) assert.deepEqual(verdict(d, "unverified"), { kind: "today" });
});

test("paste day: a number already logged on another day stays there", () => {
  assert.deepEqual(verdict(-1, "loose", "2026-12-21"), { kind: "logged", on: "2026-12-21" });
  assert.deepEqual(verdict(0, "exact", "2026-12-22"), { kind: "today" });
});

test("numbering trust", () => {
  assert.equal(numberingTrust("nyt-wordle", "high"), "exact");
  assert.equal(numberingTrust("flagle", "medium"), "loose");
  assert.equal(numberingTrust("waffle", "high"), "loose");
  assert.equal(numberingTrust("linkedin-pinpoint", "high"), "unverified");
});

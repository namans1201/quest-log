// The pure server helpers: redirect safety, site origin, validation and env reading.
import assert from "node:assert/strict";
import { test } from "node:test";
import "./server-loader.mjs";

const { safeNext, siteOrigin } = await import("../src/lib/server/urls.ts");
const { parseEmail, parseRecord } = await import("../src/lib/server/validate.ts");
const { supabaseConfig } = await import("../src/lib/server/env.ts");

test("safeNext keeps same-site paths", () => {
  for (const p of ["/", "/board", "/admin?tab=2#x", "/leaderboard?today=2030-01-01"]) assert.equal(safeNext(p), p);
});

test("safeNext refuses anything that could leave the site", () => {
  const bad = [
    null, "", "board", "//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "/\r/evil.com",
    "https://evil.com", "javascript:alert(1)", "/.//evil.com", "/a/..//evil.com", "/%2e//evil.com",
    "/auth/signout", "/api/state", `/${"a".repeat(600)}`,
  ];
  for (const v of bad) assert.equal(safeNext(v), "/", JSON.stringify(v));
  // Whatever it returns, joined to our origin, stays on our origin.
  for (const v of ["/%2F%2Fevil.com", "/@evil.com", "/..;/x"]) assert.equal(new URL("https://app.test" + safeNext(v)).origin, "https://app.test");
});

test("siteOrigin only believes x-forwarded-host when told to", () => {
  const req = { url: "http://localhost:3000/x", headers: new Headers({ host: "real.app", "x-forwarded-host": "evil.com", "x-forwarded-proto": "https" }) };
  assert.equal(siteOrigin(req, false), "https://real.app");
  assert.equal(siteOrigin(req, true), "https://evil.com"); // on Vercel the edge owns this header
  const junk = { url: "http://localhost:3000/x", headers: new Headers({ host: "a.com/@evil.com" }) };
  assert.equal(siteOrigin(junk, false), "http://localhost:3000");
});

test("emails are lower-cased, trimmed and bounded", () => {
  assert.deepEqual(parseEmail("  Ana@Example.COM "), { ok: true, value: "ana@example.com" });
  for (const v of ["", "ana", "a b@c.d", "a@b@c", `${"a".repeat(250)}@b.co`, 5]) assert.equal(parseEmail(v).ok, false, String(v));
});

test("record days are limited to 60 days back and 2 ahead", () => {
  const now = Date.parse("2030-06-15T12:00:00Z");
  const at = (day) => parseRecord({ playerId: "ana", gameId: "nyt-wordle", day, at: now }, now).ok;
  assert.equal(at("2030-04-16"), true);
  assert.equal(at("2030-04-15"), false);
  assert.equal(at("2030-06-17"), true);
  assert.equal(at("2030-06-18"), false);
});

test("half a Supabase setup is an error, none is local mode, aliases work", () => {
  const names = Object.keys(process.env).filter((n) => n.includes("SUPABASE"));
  for (const n of names) delete process.env[n];
  assert.equal(supabaseConfig().mode, "local");
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://x.supabase.co";
  assert.equal(supabaseConfig().mode, "misconfigured");
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "k";
  assert.equal(supabaseConfig().mode, "sync");
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  assert.equal(supabaseConfig().mode, "misconfigured");
});

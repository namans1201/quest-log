// Runs supabase/schema.sql in an in-memory Postgres and checks who can do what. No network, no Supabase project.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const SQL = readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8");
export const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

export async function setup() {
  const db = new PGlite();
  // Stand-ins for what Supabase provides, including its "grant everything by default" behaviour.
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth; grant usage on schema auth, public to anon, authenticated;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;`);
  await db.exec(SQL);
  await db.exec(SQL); // must be safe to re-run
  await db.query("select private.make_admin(' Boss@Example.com ')");
  const as = async (claims, sql, params = [], role = "authenticated") => {
    await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify(claims ?? {})]);
    await db.exec(`set role ${role}`);
    try {
      return (await db.query(sql, params)).rows;
    } finally {
      await db.exec("reset role");
    }
  };
  const g = (email, extra = {}) => ({ email, app_metadata: { provider: "google", providers: ["google"] }, ...extra });
  const boss = g("boss@example.com"), ana = g("ana@example.com"), ben = g("ben@example.com"), stranger = g("who@example.com");
  for (const [id, name] of [["ana", "Ana"], ["ben", "Ben"]]) {
    await as(boss, "select ql_admin_add_player($1,$2,'crab','#f5584b')", [id, name]);
    await as(boss, "select ql_admin_link_email($1,$2)", [`${id}@example.com`, id]);
  }
  const state = async (who, rev = null) => (await as(who, "select ql_state($1) s", [rev]))[0].s;
  const mark = (who, player, at = 1000, d = day(0), game = "nyt-wordle", score = "3/6") =>
    as(who, "select ql_mark($1,$2,$3::date,$4,$5,'fraction',3,6) ok", [player, game, d, at, score]).then((r) => r[0].ok);
  return { db, as, g, boss, ana, ben, stranger, state, mark };
}
export const denied = (p, code) => assert.rejects(p, (e) => { assert.equal(e.code, code, e.message); return true; });

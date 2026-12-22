// A stand-in for a Supabase project, for local testing only: fake Google sign-in + the real schema in an in-memory Postgres.
//   node tests/fake-supabase.mjs [port]      then run the app with SUPABASE_URL=http://localhost:<port> SUPABASE_PUBLISHABLE_KEY=test
import { createServer } from "node:http";
import { generateKeyPairSync, randomUUID, sign, createHash } from "node:crypto";
import { setup } from "./db-setup.mjs";

export const PEOPLE = ["boss@example.com", "ana@example.com", "ben@example.com", "stranger@example.com"];

export async function startFakeSupabase(port = 0, { empty = false } = {}) {
  const { db, as } = await setup();
  if (empty) await db.exec("delete from ql_members where not is_admin; delete from ql_players;");
  await db.query("select private.make_admin('boss@example.com','Naman')");
  const { rows: fnRows } = await db.query(`select p.proname, a.name, format_type(a.type, null) as type, p.prorettype = 'void'::regtype as isvoid
    from pg_proc p left join lateral unnest(p.proargnames, p.proargtypes::oid[]) a(name, type) on true where p.proname like 'ql\\_%' and p.pronamespace = 'public'::regnamespace`);
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = { ...publicKey.export({ format: "jwk" }), kid: "test", alg: "ES256", use: "sig", key_ops: ["verify"] };
  const b64 = (v) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");
  const codes = new Map(), refresh = new Map(), idOf = new Map();
  let queue = Promise.resolve(); // one connection, so role switching can't interleave
  const base = () => `http://localhost:${server.address().port}`;
  const userFor = (email) => {
    if (!idOf.has(email)) idOf.set(email, randomUUID());
    return { id: idOf.get(email), aud: "authenticated", role: "authenticated", email, app_metadata: { provider: "google", providers: ["google"] }, user_metadata: { email }, identities: [], created_at: new Date().toISOString() };
  };
  const session = (email) => {
    const user = userFor(email), now = Math.floor(Date.now() / 1000), rt = randomUUID();
    refresh.set(rt, email);
    const body = `${b64({ alg: "ES256", typ: "JWT", kid: "test" })}.${b64({ iss: `${base()}/auth/v1`, sub: user.id, aud: "authenticated", role: "authenticated", email, app_metadata: user.app_metadata, user_metadata: user.user_metadata, is_anonymous: false, session_id: randomUUID(), aal: "aal1", iat: now, exp: now + 3600 })}`;
    const access_token = `${body}.${sign("sha256", Buffer.from(body), { key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
    return { access_token, token_type: "bearer", expires_in: 3600, expires_at: now + 3600, refresh_token: rt, user };
  };
  const claimsOf = (req) => {
    const t = (req.headers.authorization ?? "").replace(/^Bearer /, "").split(".");
    return t.length === 3 ? JSON.parse(Buffer.from(t[1], "base64url")) : null;
  };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, base());
    const send = (status, body, headers = {}) => {
      res.writeHead(status, { "content-type": "application/json", ...headers });
      res.end(body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body));
    };
    let raw = "";
    for await (const c of req) raw += c;
    const body = raw ? JSON.parse(raw) : {};
    const path = url.pathname;
    try {
      if (path === "/auth/v1/.well-known/jwks.json") return send(200, { keys: [jwk] });
      if (path === "/auth/v1/authorize") {
        const back = url.searchParams.get("redirect_to"), challenge = url.searchParams.get("code_challenge");
        const links = PEOPLE.map((email) => {
          const code = randomUUID();
          codes.set(code, { email, challenge });
          const to = new URL(back);
          to.searchParams.set("code", code);
          return `<p><a href="${to.href.replace(/&/g, "&amp;")}">${email}</a></p>`;
        });
        return send(200, `<!doctype html><title>Fake Google</title><h1>Fake Google: choose an account</h1>${links.join("")}`, { "content-type": "text/html" });
      }
      if (path === "/auth/v1/token") {
        const kind = url.searchParams.get("grant_type");
        if (kind === "pkce") {
          const c = codes.get(body.auth_code);
          codes.delete(body.auth_code);
          if (!c || createHash("sha256").update(body.code_verifier ?? "").digest("base64url") !== c.challenge) return send(400, { code: 400, error_code: "bad_code_verifier", msg: "bad code" });
          return send(200, session(c.email));
        }
        const email = refresh.get(body.refresh_token);
        refresh.delete(body.refresh_token);
        return email ? send(200, session(email)) : send(400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" });
      }
      if (path === "/auth/v1/user") {
        const c = claimsOf(req);
        return c ? send(200, userFor(c.email)) : send(401, { code: 401, msg: "no token" });
      }
      if (path === "/auth/v1/logout") return send(204);
      const fn = path.match(/^\/rest\/v1\/rpc\/(\w+)$/)?.[1];
      const args = fnRows.filter((r) => r.proname === fn);
      if (!args.length) return send(404, { code: "PGRST202", message: "not found" });
      const claims = claimsOf(req);
      const names = Object.keys(body);
      const sql = `select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}::${args.find((a) => a.name === n)?.type ?? "unknown_argument"}`).join(", ")}) as v`;
      const run = queue.then(() => as(claims ?? {}, sql, Object.values(body), claims ? "authenticated" : "anon"));
      queue = run.catch(() => {});
      const [{ v }] = await run;
      return args[0].isvoid ? send(204) : send(200, JSON.stringify(v, (_, x) => (typeof x === "bigint" ? Number(x) : x)));
    } catch (e) {
      return send(e.code === "42501" ? 403 : 400, { code: e.code ?? "XX000", message: e.message, details: null, hint: null });
    }
  });
  await new Promise((r) => server.listen(port, "localhost", r));
  return { url: base(), session, close: () => new Promise((r) => server.close(r)) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { url } = await startFakeSupabase(Number(process.argv[2]) || 54999, { empty: process.argv.includes("--empty") });
  console.log(`fake supabase on ${url}`);
}

# QuestLog: Architecture Research

*Researched 2026-12-16. Vercel prices and limits change often, so recheck the linked pages before you rely on a number.*

**Summary**

| Area | Recommendation |
|---|---|
| 1. Storage | **Upstash Redis via the Vercel Marketplace** (free: 500K commands/mo, 256 MB). Use `localStorage` as an optimistic cache and as an offline fallback. **Neon Postgres** is the runner-up if we decide we want SQL. |
| 2. Auth | **A profile picker plus one shared household passcode** (env var), giving a signed HttpOnly cookie that `proxy.ts` checks. An optional per-user PIN goes in the same config. Don't use Vercel Password Protection (Pro only, $20/project/mo). |
| 3. "Did I play it?" | **Layered:** a one-tap manual toggle, plus a "Paste result" button that parses the share text (verified score), plus a "Did you finish?" prompt when the user comes back to the tab. Android Share Target comes in v2. Skip the bookmarklet, extension and iframe ideas. |
| 4. Reset timers | Use a ~40-line **`Intl.DateTimeFormat`-based helper** with no library. Give each game a `{ tz: 'local' \| IANA zone, resetHour }` config. Key each play record by the **game's puzzle day** (or its puzzle number), not by the calendar date. Don't depend on Temporal yet, because Safari support is too new. |
| 5. Stack | **Next.js 16.5 (App Router) + React 19.3 + TypeScript + Tailwind 4.3 + 8bitcn/ui + pixel Google Fonts.** It's already scaffolded in this repo with exactly these versions. |

---

## 1. Storage on Vercel (free tier, Dec 2026)

### What changed
- **Vercel KV and Vercel Postgres no longer exist as first-party products.** Vercel moved Postgres stores to Neon in Dec 2024, and KV moved to Upstash. New databases come from the **Vercel Marketplace**, as native integrations with env vars injected automatically and billing unified ([Vercel storage docs](https://vercel.com/docs/storage), [Marketplace storage](https://vercel.com/docs/marketplace-storage), [Upstash joins Marketplace](https://vercel.com/changelog/upstash-joins-the-vercel-marketplace)). The `@vercel/kv` and `@vercel/postgres` packages are deprecated. Use `@upstash/redis` (1.41.x) or `@neondatabase/serverless` (1.2.x) instead.
- **Edge Config was renamed "Global Config"** on 2026-07-29. The new package is `@vercel/global-config`, with env var `GLOBAL_CONFIG`; the old names still work ([changelog](https://vercel.com/changelog/edge-config-is-now-global-config)).
- **Supabase is acquiring Turso** (announced 2026-10-02). Turso keeps operating ([Supabase blog](https://supabase.com/blog/supabase-is-acquiring-turso)).
- You can provision from the CLI: `vercel install upstash` / `vercel install neon` / `vercel install supabase`. These write the credentials into `.env.local` ([docs](https://vercel.com/docs/storage)).

### Comparison for ~2–10 users storing tiny records

| Option | Free tier (verified Dec 2026) | Gotchas | Fit |
|---|---|---|---|
| **Upstash Redis** (Marketplace) | 500K commands/mo, 256 MB data, 10 MB max request, 10 GB bandwidth/mo, 1 free DB ([pricing](https://upstash.com/docs/redis/overall/pricing)) | Free DBs with **no requests for about 30 days get deleted**, but are backed up and restorable. You get warnings at 15 and 22 days ([FAQ](https://upstash.com/docs/redis/help/faq)). Some older or other pages say 14 days. A daily Vercel cron ping prevents it. | **Best.** It's an HTTP REST client (no connection pooling) with one env pair and a JSON-friendly KV model. |
| **Neon Postgres** (Marketplace) | 100 projects, 100 CU-hours per project per month, 1 GB storage per project, 5 GB egress ([Neon FAQ](https://neon.com/faqs/free-plan-limits-and-quotas)) | Scales to zero after 5 minutes idle, which adds a cold start of a few hundred ms on the first query. You need a schema and migrations (Drizzle). | Good if we want SQL for stats and joins. |
| **Supabase** | 2 active projects, 500 MB DB, 5 GB egress ([pricing](https://supabase.com/pricing)) | **Pauses after 7 days of low activity** and must then be resumed by hand ([docs](https://supabase.com/docs/guides/platform/free-project-pausing)). It's a bigger surface (auth, RLS) than we need. | Overkill. The pausing is a real risk for a family app with quiet weeks. |
| **Turso** (libSQL/SQLite, Marketplace) | 100 DBs, 5 GB, 500M rows read / 10M rows written per month ([Turso pricing](https://turso.tech/pricing)); queries over the limit are BLOCKED | Ownership is changing (Supabase acquisition). | Fine technically. There's no reason to prefer it over Upstash or Neon. |
| **Vercel Global Config** (ex-Edge Config) | Hobby: 1 store, **1 MB**, 50K reads and **250 writes/mo** included, writes take up to 10 s to propagate ([limits](https://vercel.com/docs/global-config/global-config-limits)) | Vercel's own docs say not to use it for frequently updated data. | **No** for plays. It could hold the game catalog or user list, but a JSON file in the repo is simpler. |
| **Vercel Blob** | Hobby: 1 GB, 10K simple and 2K advanced ops/mo; **when you exceed the limit, access is blocked for 30 days** ([pricing](https://vercel.com/docs/vercel-blob/usage-and-pricing)) | It's object storage. Read-modify-write of a JSON file races, and CDN caching means stale reads. | **No**, except for avatar images if we ever need them. |
| **localStorage + export** | Free, instant | Data stays on one device and one browser. There's no shared view and no cross-device sync. Safari can evict it after 7 days without a visit, unless the app is installed as a PWA. | **Use it only as a cache and offline fallback**, not as the source of truth for a multi-user app. |

### Recommendation: Upstash Redis
**Why:** the data is tiny and key-shaped, the client is a stateless HTTPS call with no pooling and no cold-start DB, and setup is a single click.

**Usage estimate:** 10 users × (around 20 reads + 15 writes) a day ≈ 350 commands/day ≈ **11K a month**, which is about 2% of the free tier.

**Setup**
1. In the Vercel dashboard, go to Project → Storage → Create → **Upstash for Redis** (or run `vercel install upstash`). Pick the free plan and the region nearest your functions.
2. Vercel injects `KV_REST_API_URL` and `KV_REST_API_TOKEN` (also exposed as `UPSTASH_REDIS_REST_*`, depending on the integration version). Run `vercel env pull .env.local`.
3. Run `npm i @upstash/redis`, then `const redis = Redis.fromEnv()` in `src/lib/db.ts` (server-only).
4. Add a daily keep-alive cron in `vercel.json` (`"crons":[{"path":"/api/cron/ping","schedule":"0 12 * * *"}]`). Hobby allows once-a-day schedules with ±59 min precision ([cron limits](https://vercel.com/docs/cron-jobs/usage-and-pricing)). Vercel labels Cron Jobs "legacy" in favor of the newer "Schedules", but they still work on all plans.

**Suggested data model** (everything is namespaced with `ql:`):
```
ql:plays:{userId}:{puzzleDay}   HASH  field=gameId  value=JSON {status, score?, puzzleNo?, shareText?, at}
ql:streak:{userId}:{gameId}     HASH  {current, best, lastPuzzleDay}      (or derive on read)
ql:prefs:{userId}               JSON  {tz, hiddenGames[], order[]}
```
One `HGETALL ql:plays:{user}:{day}` returns the whole board for a day. For the family view, fetch N users in a single `pipeline()`, which counts as N commands but is one round trip. If you want 1 year of history per user, set no TTL. Each record is about 200 B, so even 10 users × 30 games × 365 days ≈ 22 MB.

**Fallback plan:** if we later want SQL (leaderboards, ad-hoc stats), switching to Neon with one `plays(user_id, game_id, puzzle_day, status, score, puzzle_no, share_text, created_at, PK(user_id, game_id, puzzle_day))` table is a small change. Keep all DB access behind a `PlaysRepo` interface so the swap stays cheap.

---

## 2. "Simple auth"

| Pattern | Effort | Security | Notes |
|---|---|---|---|
| **Profile picker, no password** | Lowest | None: anyone with the URL can act as anyone | Fine on a LAN; risky on a public `*.vercel.app` URL that gets indexed or shared. |
| **Shared household passcode → signed cookie, then profile picker** | Low | Keeps strangers out; household members can impersonate each other, which is fine in practice | **Recommended.** |
| **Predefined users with per-user PIN** (env var JSON of `{id, name, avatar, pinHash}`) | Low–medium | Stops casual impersonation; a 4-digit PIN is brute-forceable without rate limiting | Optional toggle on top of the passcode. Rate-limit with `@upstash/ratelimit`, since Redis is already there. |
| **Vercel Password Protection** | Zero code | Good gate, but one shared password and no user identity | **Not on Hobby.** It's **$20/month per project on Pro**, or the legacy $150/month team add-on ([docs](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/password-protection)). The free alternative, Vercel Authentication, needs every visitor to have a Vercel account. |
| **Real auth** (Auth.js / Clerk / Supabase Auth) | Medium–high | Proper | Against the "keep it simple" brief. |

### Recommendation
- **`src/config/users.ts`** holds the predefined players (`id`, display name, pixel avatar, color). There's no secret in it, so it can be committed.
- **Env vars:** `QL_PASSCODE` (household passcode), `QL_SESSION_SECRET` (32+ random bytes), and optionally `QL_PINS` as a JSON map of `userId → bcrypt/scrypt hash`.
- **Flow:**
  1. The `/enter` page asks for the passcode.
  2. A server action compares it in constant time (`crypto.timingSafeEqual`) and sets the cookie `ql_session = JWT{household:true}` (signed with `jose`, HS256, HttpOnly, Secure, SameSite=Lax, 180-day expiry).
  3. The `/who` profile picker (pixel avatars) sets `ql_user` inside the same signed JWT (re-issued).
- **`src/proxy.ts`** (Next 16 renamed `middleware.ts` to `proxy.ts`; it now runs on the Node runtime by default, and setting `runtime` throws ([Next docs](https://nextjs.org/docs/app/api-reference/file-conventions/proxy))):
  - It verifies the JWT and redirects to `/enter` or `/who` when it's missing.
  - The matcher excludes `/_next`, static assets, `/manifest.webmanifest` and `/api/cron/*` (cron is protected by `CRON_SECRET` instead).
- **Re-verify inside every server action and route handler as well.** Don't rely on the proxy alone; this is defence in depth, and the Next docs say the same about proxy-only auth.
- **Libraries:** `jose` 6.3.x (tiny, Web Crypto) or `iron-session` 9.1.x (encrypted cookie, one-liner). Either works; `jose` is lighter.

**Security tradeoffs:** the passcode gate keeps out crawlers, link-sharers and random visitors, and because the cookie is signed, nobody can forge a session without the secret. It provides **no protection between household members**: anyone past the gate can pick any profile and toggle someone else's games, unless the optional PINs are enabled. A short passcode can be brute-forced if the endpoint isn't rate-limited, so add an Upstash rate limit (e.g. 5 tries per 10 minutes per IP). Rotating `QL_PASSCODE` doesn't log anyone out; rotating `QL_SESSION_SECRET` logs everyone out. The data at stake is puzzle scores, so this threat model is appropriate. Don't reuse a real password as the passcode.

---

## 3. How do we know a game was played?

Opening a link proves nothing. The candidate options:

| # | Approach | Verdict |
|---|---|---|
| a | **Manual "Played" toggle** (tap the card's checkbox) | **Must have.** It works for every game, including ones with no share text. One tap; long-press or a menu offers "skip today". |
| b | **Paste the share text** | **Primary "verified" path.** Users already press "Share" in most daily games, which copies text such as `Wordle 2,006 4/6*` + an emoji grid, or `Connections\nPuzzle #1,284` + a grid. We parse game, puzzle number, score and grid. The puzzle number is ground truth for the puzzle day. A paste box auto-detects which game the text came from, so one paste box serves all games. |
| c | **Auto-read the clipboard on focus** | **Chrome only, and opt-in.** Per [MDN Clipboard API security](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard_API), Chromium asks for the `clipboard-read` permission once when the document has focus, and the grant persists. So after a one-time grant, `readText()` on `focus` or `visibilitychange` works silently. **Firefox (127+) and Safari** don't support that permission. They need transient user activation and show a small native **"Paste" callout** that the user must tap (it's enabled after 1 s). So a click is unavoidable there. Implementation: a **"Paste result" button** that calls `navigator.clipboard.readText()` inside its click handler (one or two taps on every browser), plus a `<textarea onPaste>` fallback. Only auto-read on focus when `navigator.permissions.query({name:'clipboard-read'})` returns `granted`; never trigger a surprise prompt. HTTPS only. |
| d | **Pending state + "Did you finish?" on return** | **Should have.** When a game link is clicked (`target="_blank" rel="noopener"`), record `pending:{gameId, openedAt}` in localStorage. On `visibilitychange → visible` (more reliable than `focus` on mobile), show a pixel toast: *"Back from Wordle! [Paste result] [Mark played] [Not yet]"*. Cards show an "in progress" state until the user resolves it or the puzzle day rolls over. |
| e | **Bookmarklet / browser extension** | **Skip for now.** Game state (e.g. NYT's localStorage, or NYT's server-side state for logged-in users) belongs to the game's origin. QuestLog can't read it cross-origin. A **bookmarklet** does run in the game's origin, so it *could* scrape the DOM or localStorage and `window.open('https://questlog…/ingest#'+data)`. But it needs per-game scraping code that breaks whenever the site changes, and bookmarklets are painful on mobile. A **Chrome MV3 extension** with per-domain content scripts is the only robust auto-detection, but it's desktop only and needs a Web Store listing and maintenance. iOS would need an App Store Safari extension. Revisit in v3 at the earliest. |
| f | **Iframe embedding** | **Skip.** Spot-checked with `curl -sIL` on 2026-12-16: **NYT Wordle, Connections and Strands send `X-Frame-Options: DENY`**. **worldlegame.com** sends `SAMEORIGIN` + `frame-ancestors 'self'`. **LinkedIn games** send `SAMEORIGIN` + a frame-ancestors allowlist. globle-game.com, framed.wtf, thewikigame.com, travle.earth, costcodle.com, quordle.com and crosswordle.com sent no framing headers in the HEAD response, so they're technically frameable (JS frame-busting not tested). But even where framing works: (1) the same-origin policy stops the parent from reading the iframe, so we **still can't detect play**; (2) third-party **storage partitioning** gives the iframe a separate localStorage from the user's normal visits, which **splits their in-game streaks**; (3) ads, ToS and UX issues. |
| g | **Web Share Target** (manifest `share_target`) | **v2 nice-to-have.** It works in **Chrome, Samsung Internet and Edge on Android** (and desktop Chrome 89+) **once the PWA is installed**. **iOS Safari does not support it** ([caniuse](https://caniuse.com/mdn-manifests_webapp_share_target), [web.dev](https://web.dev/articles/web-share-target)). On Android, many games' Share button calls `navigator.share()`, so the user picks "QuestLog" and our `/share` route receives `text`, then parses it and records it. Zero copy-paste. Note that the `url` field arrives empty on Android, so read `text`. |

### Recommended layered model
```
status: 'unplayed' | 'pending' | 'played' | 'verified' | 'skipped'
```
1. **v1:** a manual toggle (→ `played`), a "Paste result" button and a global paste box (→ `verified`, with score, puzzle number and emoji grid shown on the card and in the family feed), and a pending-on-return prompt.
2. **v1.1:** Chrome auto-detect on focus (opt-in, only once permission is granted). It still asks the user to confirm before saving.
3. **v2:** a PWA install plus an Android Share Target.
4. **Not planned:** an extension, bookmarklet or iframe.

**Parser design.** Store a registry of `{ gameId, detect: RegExp, parse(text) → {puzzleNo?, score?, maxScore?, solved, grid?} }` in `src/games/parsers/*.ts`, each with **fixture tests built from real share texts**. We need to collect one real share text per game; this is a to-do for the games research. Be lenient:
- Allow commas in numbers (`2,006`).
- Allow `X/6` for a failed puzzle and `*` for hard mode.
- Strip trailing URLs and hashtags.
- Normalise emoji variation selectors.

Validate that the puzzle number is close to the expected one for today (±1 for timezone slack). If it's an old number, show "That's from 3 days ago; log it for that day?"

*Example:* Wordle #0 was 2021-06-19, so today's (2026-12-16) number should be around **2006** (computed, not checked against the live site).

---

## 4. Reset timers and "today"

### Two kinds of reset
- **`local`:** the puzzle changes at the *player's* local midnight. NYT games and most Wordle-likes work this way; the games research must confirm each one.
- **`fixed`:** the puzzle changes at a fixed wall-clock time in one IANA zone, e.g. `{tz:'America/Los_Angeles', resetHour:0}` (LinkedIn games are commonly reported as midnight PT; to verify) or `{tz:'UTC', resetHour:0}`. DST matters: midnight PT is 07:00 UTC in summer and 08:00 UTC in winter. Some games reset at a non-midnight hour, which is why we keep `resetHour` and `resetMinute`.

Config per game:
```ts
type Reset = { tz: 'local' | string /* IANA */; hour: number; minute?: number };
```

### Temporal status (Dec 2026)
Temporal ships in **Chrome/Edge 144+** and **Firefox 139+**. **Safari/iOS only from 27.3**, which caniuse lists at the leading edge or Technology Preview ([caniuse](https://caniuse.com/temporal), about 73% global support). **Don't depend on native Temporal yet.**

### Library options
- `temporal-polyfill` 1.0.9 (about 20 KB gz, actively maintained) if we want Temporal semantics now.
- `@date-fns/tz` 1.5 (date-fns v4) is a small, tree-shakable `TZDate`.
- `luxon` 3.7 is heavier.
- `date-fns-tz` hasn't been updated since 2024; prefer `@date-fns/tz`.

### Recommendation: a library-free `Intl` helper
It's about 40 lines and works in every browser and in Node:

```ts
// src/lib/time.ts
const DAY = 86_400_000;
const fmtCache = new Map<string, Intl.DateTimeFormat>();
function parts(d: Date, tz: string) {
  let f = fmtCache.get(tz);
  if (!f) fmtCache.set(tz, f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  const p = Object.fromEntries(f.formatToParts(d).filter(x => x.type !== 'literal').map(x => [x.type, Number(x.value)]));
  return p as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}
const offsetMs = (d: Date, tz: string) => {          // zone offset at instant d
  const p = parts(d, tz);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(d.getTime() / 1000) * 1000;
};
function wallToInstant(y: number, m: number, d: number, h: number, mi: number, tz: string) {
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const t1 = guess - offsetMs(new Date(guess), tz);
  return new Date(guess - offsetMs(new Date(t1), tz)); // 2nd pass fixes DST edges
}
export const resolveTz = (r: Reset, userTz?: string) =>
  r.tz === 'local' ? (userTz ?? Intl.DateTimeFormat().resolvedOptions().timeZone) : r.tz;

/** The game's own "puzzle day" (YYYY-MM-DD) that `now` falls in. */
export function puzzleDay(now: Date, r: Reset, userTz?: string): string {
  const tz = resolveTz(r, userTz), p = parts(now, tz);
  let day = Date.UTC(p.year, p.month - 1, p.day);
  if (p.hour * 60 + p.minute < r.hour * 60 + (r.minute ?? 0)) day -= DAY;
  return new Date(day).toISOString().slice(0, 10);
}
/** Instant at which the next puzzle appears. */
export function nextReset(now: Date, r: Reset, userTz?: string): Date {
  const [y, m, d] = puzzleDay(now, r, userTz).split('-').map(Number);
  const n = new Date(Date.UTC(y, m - 1, d) + DAY);
  return wallToInstant(n.getUTCFullYear(), n.getUTCMonth() + 1, n.getUTCDate(), r.hour, r.minute ?? 0, resolveTz(r, userTz));
}
```
I ran this helper in Node on 2026-12-16 and it gave the right answers for:
- LA midnight in winter (08:00Z) and summer (07:00Z);
- the 2026-03-08 and 2026-11-01 DST transition days;
- an `Asia/Kolkata` local-midnight case (18:30Z).

The Temporal equivalent, for later: `Temporal.Now.zonedDateTimeISO(tz).add({days:1}).startOfDay()`. Its `startOfDay()` handles zones whose DST jump falls at midnight.

### Defining "today" for a play record
- **Key every record by the game's puzzle day** (`puzzleDay(playedAt, game.reset, user.tz)`), never by the server's UTC date and never by the user's calendar date. Example: a game that resets at 07:00 UTC, played at 02:00 local, belongs to *yesterday's* puzzle day, and the card should still say "played" until the next reset.
- **Compute it on the client** and send it with the write. That's where the user's tz lives; also store `user.tz` in prefs so server-side reads such as the family view use the same zone. The server sanity-checks it: `|puzzleDay − serverUTCdate| ≤ 1 day`.
- **When a parsed puzzle number exists, it wins.** Derive the puzzle day from `epoch + puzzleNo` per game, and store `puzzleNo` too, so family members in different timezones compare the same puzzle.
- **Streaks** count consecutive puzzle days with `played` or `verified`. `skipped` breaks a streak; this is a product decision to confirm.
- **UI:** each card shows a countdown via a single `requestAnimationFrame`/1 s interval shared by all cards. When a reset passes, recompute `puzzleDay`, so cards flip to "new puzzle!" without a reload. Re-sync on `visibilitychange`, because timers throttle in background tabs.

---

## 5. Recommended stack (verified on npm 2026-12-16)

| Piece | Version | Why |
|---|---|---|
| **Next.js** (App Router, Turbopack) | **16.5.2** (16.5 released 2026-12-02) | One project gives us pages, server actions, route handlers, `proxy.ts` for the cookie gate, cron routes, and `next/font`. Zero-config on Vercel. |
| React | 19.3.1 | Paired with Next 16.5. |
| TypeScript | 5.x | |
| **Tailwind CSS** | **4.3.x** (4.3.5 latest; repo pins 4.3.3) | CSS-first `@theme` tokens make it easy to define the Aqua-Splash-based palette as CSS variables. |
| **@upstash/redis** | 1.41.x | See §1. |
| jose | 6.3.x | Signed session cookie (§2). |
| Tests | Vitest | Parsers and time helpers are pure functions; fixture-test them. |

**Alternative considered: Vite 8.4 + React SPA + Vercel Functions (`/api/*.ts`).** It's slightly lighter and has no RSC learning curve, but we'd hand-wire routing, API typing and an auth gate (Vercel Routing Middleware), and lose server actions and `next/font`. Since the repo is already on Next 16.5, stay with Next.

*Repo note:* `AGENTS.md` (written by `next dev`) warns that this Next version differs from model training data. Read the bundled `node_modules/next/dist/docs/` before writing code. For example, `middleware.ts` → `proxy.ts`, and there's an experimental `proxy.go`.

### Pixel-art UI resources
- **[8bitcn/ui](https://www.8bitcn.com/docs/components)** (TheOrcDev): **recommended.** It's a shadcn-registry set of about 100 retro components (buttons, cards, progress bars, dialogs, health bars) built on Tailwind. **Actively maintained:** last push 2026-12-14, about 2.1k stars, MIT. Install per component with `npx shadcn@latest add https://8bitcn.com/r/8bit-<name>.json`, so we own the code and can restyle it to our palette.
- **NES.css:** iconic (21.9k stars), but the **last npm release, 2.3.0, was Dec 2019** and the last repo push was Jan 2024. It's effectively unmaintained, and its global class CSS fights Tailwind. Use it as visual inspiration only.
- Others: Pixelact UI (small, shadcn-based), 8bit/cnlibs. They're lower priority.
- **Pixel fonts on Google Fonts** (OFL; load with `next/font/google`, self-hosted at build time with no layout shift):
  - **Press Start 2P:** the classic arcade font. Use it for logo and hero text only; it's hard to read in paragraphs.
  - **Pixelify Sans:** a variable font (400–700). Good for headings and buttons.
  - **Silkscreen:** crisp at small sizes. Good for badges, tags and filter chips.
  - **VT323:** a terminal look and very readable. Good for **countdown timers** and body text.
  - **Jersey 10 / Jersey 15:** sporty scoreboard style, for stats and streak numbers.
  - **Tiny5, Micro 5, Bytesized:** tiny or mono accents.
  - Suggested pairing: **Pixelify Sans (UI) + VT323 (timers and body) + Press Start 2P (logo only)**.
- **CSS tips:** use `image-rendering: pixelated` for sprites. Use stepped `box-shadow` borders (the 8bitcn technique) instead of images. Wrap all motion (floating sprites, coin-bounce on "played") in `@media (prefers-reduced-motion: no-preference)`. Use integer scale sprites (16 or 32 px).

---

## Open questions for the owner
1. Should the passcode gate apply to everyone? And do you want per-user PINs, or is the profile picker without PINs fine inside the household?
2. Does **"skipped"** break a streak, or only a missed day?
3. Do any family members live in **different timezones**? This affects whether the family view compares by puzzle number or by date.
4. Do you want to **install the app as a PWA** (this enables the Android Share Target and makes iOS storage durable)?
5. Should the paste box store the **full share text** (to show the emoji grid in the family feed) or just the score?

## Sources
- Vercel Storage overview: https://vercel.com/docs/storage
- Marketplace storage: https://vercel.com/docs/marketplace-storage
- Upstash joins Marketplace: https://vercel.com/changelog/upstash-joins-the-vercel-marketplace
- Edge Config is now Global Config: https://vercel.com/changelog/edge-config-is-now-global-config
- Global Config limits: https://vercel.com/docs/global-config/global-config-limits
- Vercel Blob pricing: https://vercel.com/docs/vercel-blob/usage-and-pricing
- Vercel Password Protection: https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/password-protection
- Vercel cron limits: https://vercel.com/docs/cron-jobs/usage-and-pricing
- Upstash pricing: https://upstash.com/docs/redis/overall/pricing
- Upstash FAQ: https://upstash.com/docs/redis/help/faq
- Neon free plan: https://neon.com/faqs/free-plan-limits-and-quotas
- Supabase pricing: https://supabase.com/pricing
- Supabase pausing: https://supabase.com/docs/guides/platform/free-project-pausing
- Turso pricing: https://turso.tech/pricing
- Turso on Vercel Marketplace: https://vercel.com/changelog/turso-cloud-joins-the-vercel-marketplace
- Supabase acquires Turso: https://supabase.com/blog/supabase-is-acquiring-turso
- Next.js 16.5: https://nextjs.org/blog/next-16-5
- Next.js proxy convention: https://nextjs.org/docs/app/api-reference/file-conventions/proxy
- middleware → proxy: https://nextjs.org/docs/messages/middleware-to-proxy
- Tailwind v4.3: https://tailwindcss.com/blog/tailwindcss-v4-3
- Vite 8: https://vite.dev/blog/announcing-vite8
- MDN Clipboard API security considerations: https://developer.mozilla.org/en-US/docs/Web/API/Clipboard_API
- web.dev async clipboard: https://web.dev/articles/async-clipboard
- Web Share Target: https://web.dev/articles/web-share-target
- Web Share Target support: https://caniuse.com/mdn-manifests_webapp_share_target
- Temporal support: https://caniuse.com/temporal
- Temporal in Chrome 144: https://socket.dev/blog/temporal-api-ships-in-chrome-144-major-shift-for-javascript-date-handling
- 8bitcn/ui: https://www.8bitcn.com/docs/components
- NES.css: https://github.com/nostalgic-css/NES.css
- Google Fonts (Silkscreen, Tiny5, etc.): https://fonts.google.com/specimen/Silkscreen
- npm registry (versions checked 2026-12-16): next 16.5.2, react 19.3.1, tailwindcss 4.3.5, vite 8.4.4, @upstash/redis 1.41.1, @neondatabase/serverless 1.2.2, jose 6.3.1, iron-session 9.1.1, temporal-polyfill 1.0.9, @date-fns/tz 1.5.0, luxon 3.7.2, date-fns-tz 3.2.0, nes.css 2.3.0
- Iframe header spot-check: `curl -sIL` run 2026-12-16 (see §3f)

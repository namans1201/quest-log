# QuestLog

A pixel-art board for the daily web games you play: Wordle, Connections, Krillion, Globle and many more. Clear your quests, watch each game's countdown to its next puzzle, and compare with the others on the leaderboard.

## Run it

```bash
npm install
npm run dev    # http://localhost:3000
npm test
```

## Two modes

- **Local mode** (no settings): no sign-in. Players and progress stay in this browser.
- **Sync mode** (Supabase + Google sign-in): progress follows you across devices. One admin adds players and links each one to a Google email.

Setting up Supabase, Google sign-in and a free Vercel deployment is covered in [docs/DEPLOY.md](docs/DEPLOY.md).

## What's in it

- **Board:** your favourite games (tap a heart to add or remove one) or the whole catalog, as cards or a list, with search, filters and sorting. Each game shows a countdown to its next puzzle, its puzzle number where known, and your streak (in weeks for weekly games).
- **Clearing a quest:**
  - press **Play**, and when you come back QuestLog asks whether you cleared it;
  - or paste the game's share text, which is logged under the day that puzzle belongs to;
  - or tick it by hand.
- **Leaderboard** (`/leaderboard`): points and streaks for every player.
- **Admin** (`/admin`): add, rename, restyle and delete players, link emails, and export or import a backup.

## Where things live

```
src/app/              pages (welcome, board, leaderboard, admin), API routes, sign-in routes
src/components/       UI
src/lib/              store, reset-time math, streaks, share-text parser, server code
src/data/games.ts     generated catalog, do not edit
supabase/schema.sql   database
tests/                node:test tests
```

To change a game, edit `docs/research/games-*.json` or the overrides in `scripts/build-catalog.mjs`, then run `node scripts/build-catalog.mjs`.

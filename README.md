<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/welcome-night.png">
  <img src="docs/images/welcome-day.png" alt="QuestLog's title screen: a pixel-art sea with a yacht, a palm island and a lighthouse" width="100%">
</picture>

# QuestLog

**Every daily puzzle, one board.**

Wordle, Connections, Globle, Krillion and 84 more, on one pixel-art board.<br>
Clear your quests before the world resets, keep your streaks alive, and see who's on top.

![Next.js 16](https://img.shields.io/badge/Next.js-16-0E2A33?style=flat-square)
![React 19](https://img.shields.io/badge/React-19-3FA3A8?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-5-4D8DE8?style=flat-square)
![Supabase](https://img.shields.io/badge/Supabase-optional-5BC27A?style=flat-square)

</div>

## Why

Daily games are scattered across dozens of sites, and each one resets at its own time. QuestLog keeps them in one place: what's left today, how long you have, and how everyone else is doing.

## The board

![The board: game cards with countdowns, streaks and cleared stamps](docs/images/board.png)

- **88 games** across words, logic, geography, trivia, movies, music, sports and more. Heart the ones you play.
- **A live countdown on every card**, based on when that game resets.
- **Your view:** cards or a list, with search, filters and sorting.

Opening a game never counts as playing it. To clear a quest, you can:

1. **Press Play.** When you come back, QuestLog asks whether you cleared it.
2. **Paste your result.** It finds the game, the day and, for most games, your score.
3. **Tick it off** by hand.

## The leaderboard

![The leaderboard: a podium of pixel-art characters above the points table](docs/images/leaderboard.png)

Compare today, this week or all time.

| Points | For |
|---|---|
| **10** | each quest you clear |
| **+20** | clearing five or more in a day |
| **+5** | each day you keep your streak going |

## The little things

<img src="docs/images/board-phone.png" alt="The board on a phone" width="240" align="right">

- **Twelve animated characters** to play as, from a crab to a narwhal.
- **A living title screen.** Click the sun for night, and the lighthouse lights up. Watch for dolphins.
- **Fits your phone** as well as your desktop.
- **Your progress travels with you** when you sign in with Google.
- **Works through a dropped connection.** Anything you tick is saved and sent later.
- **Invite only.** One admin adds the players and chooses which Google accounts can sign in.

<br clear="right">

## Run it

You need [Node.js](https://nodejs.org) 22.15 or newer.

```bash
git clone https://github.com/namans1201/quest-log.git
cd quest-log
npm install
npm run dev
```

Open [localhost:3000](http://localhost:3000) and press start. There's nothing to set up: players and progress stay in your browser.

**Want accounts and a shared leaderboard?** The [deployment guide](docs/DEPLOY.md) puts it online with Supabase, Google sign-in and Vercel, all on free plans.

## Under the hood

Next.js, React, TypeScript and Tailwind CSS, with Supabase for sign-in and data.

```
src/app/              pages, API and sign-in routes
src/components/       the board, leaderboard, characters and ocean
src/lib/              progress, reset times, streaks, reading results
src/data/games.ts     the game catalog (generated)
supabase/schema.sql   the database and its access rules
tests/                run with npm test
```

**Adding or changing a game:** edit `docs/research/games-*.json` or the overrides in `scripts/build-catalog.mjs`, then run `node scripts/build-catalog.mjs`.

The look is described in the [design notes](docs/design.md).

---

<div align="center">
<sub>A fan-made organizer. Each game belongs to its own creators, and QuestLog only links to them.</sub>
</div>

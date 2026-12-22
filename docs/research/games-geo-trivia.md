# Geography, trivia, history and wiki daily games: research summary

Researched on 2026-12-16 (around 23:50–00:10 UTC). The machine-readable data is in `games-geo-trivia.json` (29 entries).

Method: I fetched each site's live HTML and JS bundles and read the code that sets the day key, the countdown, the share text and the epoch. I used FAQ text where the site had one, and web sources for a few share formats and numbers. Where the evidence is code, the `source` field says so.

## Reset times

**Local midnight** (the player's own device timezone). This is most of them:
Globle, Globle: Capitals, Worldle, Flagle, Travle, Statele, GeoGrid, GeoConnections, WhenTaken, WhereTaken, Historicale, HexHunt, MapTap (it has an optional UTC mode), Chronophoto, Countryle, Costcodle, The Wiki Game Daily, and probably Murdle (low confidence).

**Fixed global time.** The app needs a timezone-aware countdown for these:

| Game | Reset | Timezone | Notes |
|---|---|---|---|
| Krillion | 00:00 | America/New_York | 05:00 UTC in winter (EST), 04:00 UTC in summer (EDT) |
| Thrice | 00:00 | America/New_York | From the site's countdown JS |
| Redactle | 16:00 | UTC | From the epoch constant and the About page |
| Tradle | 00:00 | UTC | Day key comes from `DateTime.now().toUTC()` |
| Wikitrivia (daily) | 00:00 | UTC | |
| Metazooa / Metaflora | 00:00 | UTC | |
| FoodGuessr | 00:00 | UTC | Stated in the FAQ |
| Thursday Thirty | Thursday 00:00 | UTC | Weekly, low confidence |
| TimeGuessr | probably 07:00 | UTC | The server picks the daily. It did not roll over at 00:00 UTC. Low confidence |
| GeoGuessr Daily | unknown | | It did not roll over at 00:00 UTC. Poll `/api/v3/challenges/daily-challenges/today` and watch for the token to change |

## Puzzle numbers I can compute (values for 2026-12-16)

- Worldle: #0 was 2022-01-21, so today is #1790.
- Flagle: #0 was 2022-02-21, so today is #1759.
- Statele: #0 was 2022-12-07, so today is #1470.
- Tradle: #0 was 2022-03-06 (UTC date), so today is #1746.
- Travle: #1 was 2022-12-15, so today is #1463.
- WhenTaken: #1 was 2024-02-28, so today is #1023. A public post of #215 dated 2024-09-29 confirms this.
- MapTap: #0 was 2024-06-21, so today is #908. The share text uses the date, not this number.
- Costcodle: #2 was 2023-09-21, so today is #1184.
- HexHunt: #1 was 2026-08-19, so today is #120.
- Krillion: #1 was 2026-07-16 (New York date). Today is #154, and #153 is still live until midnight in New York. A report of #138 on 2026-11-30 confirms this.
- Redactle: 112 + whole days since 2022-07-27 16:00 UTC. Today is #1714.
- Thrice: #310 was 2024-06-05. That makes the 2026-12-15 New York game #1233, assuming no days were skipped. Medium confidence.
- Historicale: day 0 is 2026-06-15, so today is #184 (it could be off by one).

## Share-text detection

Pasted results can be matched for: Globle and Globle: Capitals (the header has the date, so the URL tells them apart), Worldle, Flagle, Statele, Tradle, Travle, Countryle, GeoGrid (match the `Board #` line), WhenTaken, MapTap (the `maptap.gg Month Day` line), TimeGuessr, Historicale, HexHunt, Wiki Game Daily (`A ➡️ B ⏰ time 🦶clicks` plus the URL), Wikitrivia, Redactle, Krillion, Thrice and Costcodle.

There is no verified format for GeoConnections, Chronophoto, Metazooa (the regex is a guess), FoodGuessr, GeoGuessr or Murdle.

## Embedding in an iframe

These send headers that block embedding:
- Krillion
- Thrice
- FoodGuessr
- GeoGuessr
- oec.world (Tradle's main host; the games.oec.world host does not block)

The rest send no X-Frame-Options or frame-ancestors header. I did not test for JavaScript frame-busting. Inside an iframe, the game's localStorage is partitioned, so streaks and progress would not match what the user sees on the real site. Opening games in a new tab is the safer default.

## The garbled names

- **"Krillion" / "Skrillion"** is **Krillion** (krillion.io). It is a daily trivia game: 7 prompts, and rare answers score more. It launched in July 2026 and is very popular. Look-alike sites exist (playkrillion.com, krillion.game), so link to krillion.io.
- **"Noirillik"** is not confirmed. Two guesses, both low confidence:
  - **Murdle**: a noir-style murder-mystery daily, and "Mur-dle" is close in sound.
  - **Nerdle**: a maths Wordle, outside my scope.

  Krillion's creator also links to **Chainle** (chainle.io, a word chain) and **Moondle** (moondle.io, categories). A Krillion-like Irish trivia game, **Boreen**, also exists.

## Dead or changed games

None of the requested games has shut down. Changes worth knowing:
- **Wikitrivia** now has a daily mode.
- **Costcodle** added a "Checkout" mode next to Classic.
- **Countryle** loads itself in an iframe.
- **Factle** (factle.app) now redirects to a Front Office Sports trivia page.

## Open questions

1. Confirm the TimeGuessr and GeoGuessr rollover times by checking again at around 07:00 UTC and 08:00 UTC.
2. Get the share formats for Metazooa, Chronophoto, GeoConnections and FoodGuessr by playing once.
3. Decide whether weekly games such as Thursday Thirty belong in the app.

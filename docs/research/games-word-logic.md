# Word and logic daily games: research summary

Researched on 2026-12-15/16. The full data is in `games-word-logic.json`, which has 38 games. Every entry includes reset time, numbering formula, share-text regex, whether the site can be put in an iframe, and sources.

## Reset times at a glance

| Rule | Games |
|---|---|
| **Player's local midnight** | Wordle, Connections, Strands, Pips, Connections: Sports Edition, Quordle, Octordle, Contexto, Crosswordle, Murdle, Minute Cryptic (low confidence) |
| **Local midnight AND local noon** | Phrazle (2 puzzles/day) |
| **00:00 US Eastern** (05:00 UTC winter / 04:00 UTC summer) | NYT Tiles, Clues by Sam, Bracket City, M-W Blossom, WaPo Keyword (low confidence) |
| **03:00 US Eastern** | NYT Spelling Bee, NYT Letter Boxed |
| **Evening before, US Eastern** (Tue–Sat puzzles at 22:00 ET the previous day; Sun/Mon puzzles at 18:00 ET the previous day) | NYT Crossword, Mini, Midi, Sudoku |
| **20:00 US Eastern** | Semantle (01:00 UTC in winter) |
| **00:00 Pacific** (08:00 UTC winter / 07:00 UTC summer) | All LinkedIn games: Queens, Tango, Zip, Mini Sudoku, Pinpoint, Crossclimb, Patches, Wend, Sumbreak |
| **03:00 Pacific** | Squaredle (from source code, medium confidence) |
| **00:00 UTC by default, user can switch to local** | Waffle, Nerdle |
| **00:00 UK time** | Guardian crosswords (low confidence) |
| **Unknown** | Puzzmo (page data hints at 06:00 UTC; low confidence) |

**What this means for the app:** a single "midnight" timer is wrong for more than half the list. Each game needs a reset rule. The rule types are `local-midnight`, `fixed` (an IANA time zone plus a time), and two special cases:
- a per-weekday schedule for the NYT crossword family
- two resets a day for Phrazle

For Waffle and Nerdle, the app should let the user choose UTC or local, matching the game's own setting. Use `Intl`/IANA time zones so daylight-saving changes are handled automatically.

## Puzzle numbering (checked against December 2026 numbers)

| Game | Formula | Number for 2026-12-16 |
|---|---|---|
| Wordle | #0 = 2021-06-19 | 2,006 |
| Connections | #1 = 2023-06-12 | 1,284 |
| Strands | #1 = 2024-03-04 | 1,018 |
| Pips | #1 = 2025-08-18 | 486 |
| Connections: Sports Edition | #1 = 2024-09-24 | 814 |
| Quordle / Octordle | #0 = 2022-01-24 | 1787 (same number for both) |
| Nerdle | #1 = 2022-01-20 | 1792 |
| Contexto | #0 = 2022-09-18 | 1550 |
| Semantle | #1 = 2022-01-29 | changes at 20:00 ET; 1782 from 2026-12-15 20:00 ET |
| Waffle | #0 = 2022-01-21 | 1790 (medium confidence) |
| Crosswordle | #1 = 2022-11-21 | 1487 (from source code) |

The LinkedIn numbers below are for 2026-12-15 in Pacific time:

| LinkedIn game | Formula | Live number seen |
|---|---|---|
| Queens | #1 = 2024-05-01 | NO.959 |
| Tango | #1 = 2024-10-08 | NO.799 |
| Zip | #1 = 2025-03-18 | NO.638 |
| Mini Sudoku | #1 = 2025-08-12 | – |
| Patches | #1 = 2026-03-18 | NO.273 |
| Wend | #1 = 2026-06-09 | NO.190 |
| Sumbreak | #1 = 2026-11-18 | NO.28 |

For fixed-time games, work out the puzzle's date in the anchor time zone before applying the formula. NYT crosswords are identified by date, not by number.

## Paywalls
- **NYT subscription needed:** Crossword, Midi, Letter Boxed, Tiles.
- **Partly paywalled:** Spelling Bee has a limited free play. The NYT help centre now lists the Mini as subscriber-only, which is a change from before.
- **Free:** Wordle, Connections, Strands, Pips, Sudoku, Sports Edition.
- **Free login needed:** LinkedIn games. You can't play without a LinkedIn login.
- **Free with optional extras:** Squaredle, Puzzmo, Octordle (Gold).

## Embedding (checked with `curl -sI`)
- **Cannot be embedded:** every NYT game (`X-Frame-Options: DENY`), LinkedIn, Contexto, Clues by Sam, Waffle, Phrazle (Solitaired), Blossom and Bracket City.
- **No blocking headers:** Quordle, Octordle, Nerdle, Semantle, Squaredle, Crosswordle, Murdle, Minute Cryptic and Puzzmo. Even these may need a login, fight with cookies, or be unwelcome to the site owner.

**Recommendation:** open every game in a new tab. Don't use iframes.

## Detecting "played"
Opening a link should not mark a game as played. Most games have a "Share" button that copies text with a recognisable first line. If the user pastes that text into QuestLog, the app can match it against `share.headerRegex` to:
- auto-mark the right game
- read the puzzle number and check it is today's
- optionally store the score

Games with no share text need a manual "Done" button: Spelling Bee, Letter Boxed, Tiles, Sudoku, Murdle, Minute Cryptic and Puzzmo. Of the share formats:
- **Checked from source code:** Waffle, Semantle, Contexto and Quordle.
- **Checked from real posts:** Pips.
- **Written from memory, need checking with real pastes:** the rest, including LinkedIn, Bracket City and Clues by Sam.

## What has changed recently
- **New NYT games:** the **Midi Crossword** (February 2026) and **Crossplay** (January 2026). Crossplay is a two-player app game, not a daily, so it is left out.
- **Retired NYT games:** Vertex was retired in August 2024. The `/puzzles/vertex` page redirects to a goodbye article, and `/games/digits` and `/games/zorse` redirect to the games hub.
- **New LinkedIn games:** **Patches** (March 2026), **Wend** (June 2026) and **Sumbreak** (November 2026). The other six LinkedIn games are still running.
- **Moved sites:**
  - `octordle.com` (formerly Britannica's) now redirects to Merriam-Webster.
  - `quordle.com` also redirects to Merriam-Webster.
  - `phrazle.com` redirects to `solitaired.com/phrazle`. A separate `phrazle.gg` also exists, and it is unclear which one is canonical.
  - Bracket City is now run by The Atlantic.
- **Seasonal:** "Connections: Soccer Edition" was a limited 2026 World Cup spin-off and is left out.
- **Not found:** "Spellcheck". `spellcheck.xyz` doesn't respond and I found no daily game with that name, so it is left out.

## The garbled names from the voice note (outside my scope, but answered)
- **"Krillion" / "Skrillion"** = **Krillion** (krillion.io). It is a trivia game where rare answers score more, not a word or logic game. It launched in July 2026 and is now very popular. It resets at 00:00 ET. Dive #1 = 2026-07-16, so #153 = 2026-12-15.
- **"Noirillik"** = almost certainly **Noillirk**. It is Krillion's sister game, and its name is "Krillion" spelled backwards. It reverses the scoring, so the *most common* answer wins. It is a survey/trivia game. Its official URL was not confirmed.
- **"Puffer Party"** was not found. The closest matches are Pufferdle, a Stardew Valley fish Wordle, and Puffer Pop on Steam. This is for the other agent to settle.

## Questions for the user
1. Should Puzzmo be one card or several? Should NYT Sudoku and Pips be tracked per difficulty?
2. Should paywalled NYT games be shown by default or hidden behind a "subscriber" toggle?
3. Should Waffle and Nerdle follow their default UTC reset or the player's local midnight?

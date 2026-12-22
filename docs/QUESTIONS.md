# Questions for you

Each one has a default already built into the prototype, so nothing is blocked. Answer whichever you like.

## Big ones

1. **Tech stack:** I scaffolded **Next.js 16.5 + React 19 + TypeScript + Tailwind 4**, the usual choice for Vercel. OK to keep?
2. **Palette:** "Aqua Splash Arcade" is built around Aqua Splash `#85CED1` (see `docs/design.md`). Keep it, or try a dark "night-dive" theme as well?

## Game list

3. **Names I decoded from your message.** Confirm?
   - Krillion = krillion.io
   - Noirillik = Noillirk (noillirk.com). It moves to crowdict.com by 31 Dec, so I'll switch the link then.
   - Film Link = FilmLink (filmlink.io)
   - Puffer Party = Krillion's multiplayer party mode (krillion.io/party). Right now it's a link on the Krillion card, not its own card.
4. **Starter lineup:** Krillion, Noillirk, FilmLink, Globle, Wiki Game Daily, Wordle, Connections, Strands. Add the Mini or others?
5. **Paywalled NYT games** (Crossword, Midi, Mini, Letter Boxed, Tiles; Spelling Bee is partly free) are shown with a "$ subscription" badge. Should they be hidden behind a "subscriber" toggle instead?
6. **Weekly games:** Episode and Thursday Thirty are in, with a weekly timer. Keep them?
7. **Games with options:**
    - Should Puzzmo be one card or one per game?
    - Should NYT Sudoku be tracked per difficulty?
    - Should Immaculate Grid get separate NFL, NBA and NHL cards?
8. **Region-dependent resets:** LoLdle, Pokédle and Smashdle reset at 22:00 or 06:00 UTC depending on region. The default is the EU reset. Should each player pick their region?

## Streaks and data

9. Should a missed day break the streak, or only a day you skip on purpose? (Right now any missed day breaks it.)
10. Do players live in different timezones? That decides whether the family view compares players by puzzle number or by date.
11. Store the full share text, so the family feed can show emoji grids, or just the score?

## Research still to verify (needs a real play)

- Paste formats for Metazooa, Chronophoto, GeoConnections, FoodGuessr, NYT Spelling Bee, Letter Boxed, Tiles and Sudoku, Blossom, Murdle and Puzzmo. These games have no auto-detection yet; the manual ✓ works for all of them.
- Most share-text patterns were checked only against sample text the research wrote, not real pasted results. Real pastes will show which ones need fixing.
- Reset times with low confidence: TimeGuessr (probably 07:00 UTC), GeoGuessr daily (unknown), Puzzmo (maybe 06:00 UTC), WaPo Keyword, Plot Thread.
- Moviedle is left out: moviedle.app now serves a gambling spam page, and the likely real site couldn't be verified.

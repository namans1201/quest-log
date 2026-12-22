# Pop-culture, movie, music, sports and video-game dailies: research notes

Researched 2026-12-15/16. The machine-readable catalog is `games-popculture.json` (25 entries).
Most reset times and numbering come from the games' own JS bundles, fetched with curl and searched in a scratch folder. Where a fact comes from a third-party guide or a search summary, the `source` field says so.

## 1. What the dictated names mean

| User said | Real game | Confidence | Why |
|---|---|---|---|
| **Krillion / Skrillion** | **Krillion**: https://krillion.io | **High** | A real viral daily trivia game, launched July 2026, about 6M daily players (Euronews, 2026-12-05). Seven prompts a day, and rarer answers score more. "Skrillion" is a mis-hearing of it. |
| **Puffer Party** | **Puffer Party**: Krillion's multiplayer mode, https://krillion.io/party | **High** | It is in Krillion's own nav menu and JS bundle ("Basically hot potato but for krillion"). It is a mode, not a separate daily game. |
| **Noirillik** | **Noillirk**: https://noillirk.com (moving to **crowdict.com** by 2026-12-31) | **High** | It is "krillion" spelled backwards: the reverse of Krillion, where the most common answer wins. The site links back to Krillion, and the spoken "Noi-rill-ik" matches "Noillirk". |
| **Film Link** | **FilmLink**: https://www.filmlink.io | **High** | "The Daily Movie Connection Game". It works like the Wiki Game but with movies (chain movie → actor → movie). It fits next to "Wiki Game Daily" in the user's list. Launched 2026-02-25. |

Alternates considered:
- Film Link: Plot Thread (movie Connections), Typecasted, Movie to Movie, Linked, CineNerdle/Cine2Nerdle.
- Noirillik: Nerdle (unlikely).
- Puffer Party: Pufferdle, a Stardew fish guesser (unlikely).

Krillion's sister and "-illion" games, all included: Cosmillion and Noillirk/Crowdict. Also seen but not cataloged: Hivemind (playpindrop.app), Quizzara, Farflung, Outlier, Anything Grid, and Chainle (cross-promoted by Krillion).

**Warning:** **krillion.me** is a lookalike site ("Free Archive") and probably not official. Use **krillion.io**, which the press and the game's og:url use.

## 2. Reset-time summary (what the countdown timer needs)

| Reset rule | Games |
|---|---|
| **Player's local midnight** | Framed, Actorle, Box Office Game, Bandle, Lyricle*, GuessThe.Game, Squirdle, Costcodle, Noillirk |
| **Local midnight on Monday (weekly)** | Episode |
| **00:00 America/New_York** (05:00 UTC in winter, 04:00 UTC in summer) | Krillion, Cosmillion (since 2026-11-11), Spotle, Songless, CineNerdle, Poeltl |
| **06:00 America/New_York** | Immaculate Grid (Sports Reference), medium confidence |
| **00:00 UTC** | FilmLink (high), Plot Thread (low) |
| **≈03:00 UTC** (UTC-3, likely America/Sao_Paulo) | Gamedle, inferred from its `/remainingTime` server endpoint |
| **Two fixed regions, no DST**: Europe 22:00 UTC or America 06:00 UTC | LoLdle, Smashdle, Pokédle. Needs a per-user region setting. |

\* Lyricle computes the reset as epoch + n×24h, so for DST-observing users it is off by one hour for part of the year.

## 3. Findings to plan around

- **moviedle.app is now a gambling spam site** ("HOKI178 … Slot88"). The live Moviedle appears to be **moviedle.xyz**, linked from Actorle. That domain was blocked by this network's DNS filter (Cisco Umbrella), so it is unverified and should be re-checked.
- **The original Heardle is dead.** heardle.app redirects to open.spotify.com. Songless (Less Games) is the main live successor. heardle.info is an SEO aggregator and is not listed.
- **Poeltl moved to poeltl.nbpa.com**, now run by the NBPA. **Immaculate Grid moved to sports-reference.com/immaculate-grid/** and sits behind a Cloudflare bot challenge, so its reset time and numbering are less certain.
- **Several games keep the "today" logic on the server:**
  - Gamedle exposes `GET /remainingTime`, which returns "H:M" as plain text. QuestLog could poll it.
  - Poeltl puts `gameNumber` in its landing page HTML.
  - CineNerdle has `/api/puzzles/today`.
- **Answer spoilers:** Squirdle's `data/daily.json` lists every future answer through 2028. Never display it.
- **Iframes:** these sites refuse to be framed: Krillion, Bandle, Songless, Lyricle, Poeltl, Gamedle and Sports Reference. The others send no header blocking it. Even where framing works, browsers partition iframe storage, so the game's own streak or progress won't carry over to a normal tab. **Recommendation:** open games in a new tab and do not rely on iframes.

## 4. How to mark a game as "played"

Opening the link should not count as playing. The data here supports three tiers:

1. **Paste the share text.** Almost every game copies a result to the clipboard with a recognizable first line, for example `Krillion #154 🦐`, `Framed #1741`, `Spotle.io #1692`, `Bandle #1582 3/5`, `#GuessTheGame #1677` or `Squirdle Daily 1800 - 4/8`. Each JSON entry has a `share.headerRegex`. If the puzzle number in the pasted text matches today's computed number, QuestLog can mark the game done for today and store the score.
2. **One-tap "Mark played"** as a fallback, for games without a known share format (CineNerdle, Moviedle, Gamedle).
3. **Note on date-only games:** FilmLink, Plot Thread and Box Office Game identify the puzzle by date, not number. The regex captures the date instead.

## 5. Puzzle numbering (today = 2026-12-16)

The app can compute today's number as `epochNumber + daysSince(epoch)` in the game's reset timezone.

| Game | #1 date (epoch) | 2026-12-16 | How verified |
|---|---|---|---|
| Krillion | 2026-07-16 | #154 | code |
| Framed | 2022-03-12 | #1741 | code |
| GuessThe.Game | 2022-05-15 | #1677 | code |
| Spotle | 2022-04-30 | #1692 | guide number plus a code constant |
| Poeltl | 2022-02-25 | #1756 | live page showed #1755 on 12-15 |
| Squirdle Daily | 2022-01-12 | #1800 | daily.json |
| Costcodle | #2 = 2023-09-21 | #1184 | code |
| CineNerdle | #132 = 2023-03-14 | #1505 | code |
| Cosmillion | #28 = 2026-11-11 | #63 | code |
| Noillirk | 2026-10-15 | ≈#63 | live #62 on 12-15 |
| Bandle | 2022-08-18 | ≈#1582 | one guide data point |
| LoLdle | 2022-07-08 | ≈#1623 | guide; varies by region |
| Immaculate Grid | 2023-04-04 | ≈#1353 | launch date only; low confidence |
| Episode (weekly) | week #1 = 2022-09-05 | week #224 | code |

## 6. Open questions for the user

1. Is "Noirillik" Noillirk? It moves to crowdict.com this month, so which URL should QuestLog store?
2. Should Puffer Party be its own card, or a link inside the Krillion card? It is multiplayer and has no daily reset.
3. For the LoLdle-family games, should QuestLog default each user's region from their timezone, which is what the games do?
4. Should Immaculate Grid include the other sports (NFL, NBA, NHL) as separate cards?
5. Weekly games such as Episode need a "this week" state as well as "today". Is that OK?

# QuestLog — Design Direction

> Working name: **QuestLog**. Every daily game is a "quest"; you clear quests, keep streaks, and wait for the world to reset.

## Mood

Retro 8/16-bit arcade meets a calm seaside: chunky pixel borders, hard drop-shadows,
a gently animated pixel ocean on the welcome screen, and **Aqua Splash** (Pantone 14-4812,
Color of the Year 2027) as the hero colour. Playful but not noisy; readable first.

## Palette — "Aqua Splash Arcade"

| Token | Hex | Role |
|---|---|---|
| `aqua` | `#85CED1` | **Hero** — Aqua Splash. Primary surfaces, active chips, XP bar fill |
| `aqua-deep` | `#3FA3A8` | Pressed/hover state of aqua, links |
| `lagoon` | `#1D5C63` | Secondary dark surface, card headers |
| `abyss` | `#0E2A33` | Ink: text, pixel borders, hard shadows |
| `foam` | `#EEF9F8` | Page background (light) |
| `sand` | `#FFF4DE` | Card body, warm paper tone |
| `coral` | `#FF7A59` | Accent / call to action ("PLAY") — complementary to aqua |
| `sun` | `#FFD166` | Coins, stars, streak flame, "resets soon" |
| `berry` | `#EF476F` | Errors, "expires in < 1h" |
| `kelp` | `#5BC27A` | Cleared / played state |
| `orchid` | `#9B7EDE` | Category tint (logic / misc) |

Category tints (card stripe + chip): word = `aqua`, logic/math = `orchid`, geography = `kelp`,
trivia/knowledge = `sun`, movies/TV = `coral`, music = `berry`, sports = `#4D8DE8`, video-games = `#B565C9`.

Contrast: body text is always `abyss` on `foam`/`sand`/`aqua` (all pass WCAG AA). White text only on
`lagoon`/`abyss`.

## Type

- Display / headings: **Press Start 2P** (sparingly — titles, buttons, counters)
- UI / body: **Pixelify Sans** or **Silkscreen** for labels; fallback to a clean sans (system-ui) for long text
- Numbers (timers): **VT323** — tall, legible pixel digits

## Pixel components

- `PixelBox` — 3px `abyss` border with stepped (notched) corners via `clip-path`, 4px hard offset shadow, press-down on click
- `PixelButton` — same, with a 2-frame press animation
- `XPBar` — segmented bar: N of M quests cleared today
- `QuestCard` — category stripe, emoji/pixel icon, name, puzzle #, countdown, PLAY + ✓ CLEAR, stamp "CLEARED" when done
- `CountdownChip` — VT323 digits; turns `sun` under 3h, `berry` under 1h
- Sprites: CSS-pixel (box-shadow) or tiny inline SVG — waves, clouds, coin, star, heart, flame

## Welcome page (interactive)

1. Animated pixel ocean (parallax wave rows in aqua shades), drifting pixel clouds, a bobbing boat/buoy.
2. Big title "QUESTLOG" with a subtle wobble; "PRESS START" blinking.
3. Press any key / tap → **Choose your player** screen: predefined player cards (pixel avatar, name,
   today's progress). Arrow keys / click to pick; Enter to start.
4. Cursor leaves a short trail of pixel sparkles; clicking the ocean makes a splash.
5. Respect `prefers-reduced-motion` (freeze animations, keep layout).

## Board ("Today's Quests")

- Header: player avatar + name, XP bar (cleared/total), streak flame, "next reset in …".
- Views: **Cards** (default) and **List** (compact table) toggle.
- Filters: category chips, status (All / To do / Cleared), "My lineup" vs "Discover", search, sort
  (resets soonest · A→Z · category).
- Each player curates their lineup (pin games from the full catalog).
- "Paste result" box: paste any share text → auto-detect game + puzzle # → mark cleared with score.

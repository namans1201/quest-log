#!/usr/bin/env node
/**
 * Merge docs/research/games-*.json (raw research) into src/data/games.ts (typed app catalog).
 * Re-run after editing research or the overrides below:  node scripts/build-catalog.mjs
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "docs/research");

const CATEGORY_MAP = {
  word: "word",
  logic: "logic",
  math: "logic",
  puzzle: "logic",
  geography: "geography",
  geo: "geography",
  trivia: "trivia",
  knowledge: "trivia",
  history: "trivia",
  wiki: "trivia",
  science: "trivia",
  movies: "movies",
  movie: "movies",
  tv: "movies",
  film: "movies",
  music: "music",
  sports: "sports",
  "video-games": "video-games",
  gaming: "video-games",
  visual: "visual",
  image: "visual",
  art: "visual",
  misc: "trivia",
};

/** Per-game hand overrides: icon, starter lineup, schedule fixes, exclusions. */
const OVERRIDES = {
  // the user's own list → starter lineup
  "nyt-wordle": { icon: "🟩", starter: true },
  "nyt-connections": { icon: "🟪", starter: true },
  "nyt-strands": { icon: "🧵", starter: true },
  magnitudle: { icon: "📏" },
  "nyt-mini": {
    icon: "✏️",
    reset: { type: "fixed", tz: "America/New_York", localTime: "22:00", labelsNextDay: true, byWeekday: { 0: "18:00", 1: "18:00" } },
  },
  "nyt-midi": {
    icon: "📝",
    reset: { type: "fixed", tz: "America/New_York", localTime: "22:00", labelsNextDay: true, byWeekday: { 0: "18:00", 1: "18:00" } },
  },
  "nyt-crossword": {
    icon: "📰",
    reset: { type: "fixed", tz: "America/New_York", localTime: "22:00", labelsNextDay: true, byWeekday: { 0: "18:00", 1: "18:00" } },
  },
  "nyt-sudoku": {
    icon: "🔢",
    reset: { type: "fixed", tz: "America/New_York", localTime: "22:00", labelsNextDay: true, byWeekday: { 0: "18:00", 1: "18:00" } },
  },
  "nyt-spelling-bee": { icon: "🐝" },
  "nyt-letter-boxed": { icon: "🔲" },
  "nyt-tiles": { icon: "🀄" },
  "nyt-pips": { icon: "🁢" },
  "nyt-connections-sports": { icon: "🏟️" },
  quordle: { icon: "4️⃣" },
  octordle: { icon: "8️⃣" },
  "mw-blossom": { icon: "🌸" },
  waffle: { icon: "🧇" },
  nerdle: { icon: "➗" },
  contexto: { icon: "🧭" },
  semantle: { icon: "🧠" },
  squaredle: { icon: "🔠" },
  phrazle: { icon: "💬" },
  "bracket-city": { icon: "🏙️" },
  crosswordle: { icon: "✖️" },
  "clues-by-sam": { icon: "🕵️" },
  murdle: { icon: "🔪", publisher: "G. T. Karber" },
  "minute-cryptic": { icon: "⏱️" },
  "wapo-keyword": { icon: "🔑" },
  "guardian-quick-crossword": { icon: "🗞️" },
  "linkedin-queens": { icon: "👑" },
  "linkedin-tango": { icon: "🌗" },
  "linkedin-zip": { icon: "〰️" },
  "linkedin-mini-sudoku": { icon: "🔢" },
  "linkedin-pinpoint": { icon: "📍" },
  "linkedin-crossclimb": { icon: "🪜" },
  "linkedin-patches": { icon: "🧩" },
  "linkedin-wend": { icon: "➰" },
  "linkedin-sumbreak": { icon: "➕" },
  puzzmo: { icon: "🎲" },

  // pop culture
  krillion: { icon: "🦐", starter: true, shareRegex: "^Krillion (?:⟲ )?#(\\d+)", links: [{ label: "Puffer Party", url: "https://krillion.io/party" }] },
  "krillion-puffer-party": { exclude: true }, // a multiplayer mode of Krillion with no daily reset → link on Krillion's card
  noillirk: { icon: "🦀", starter: true },
  filmlink: { icon: "🎞️", starter: true },
  framed: { icon: "🎬" },
  moviedle: { exclude: true }, // moviedle.app now serves spam; moviedle.xyz unverified
  actorle: { icon: "🎭" },
  "box-office-game": { icon: "💰" },
  cinenerdle: { icon: "🍿" },
  "plot-thread": { icon: "🧶" },
  bandle: { icon: "🎸" },
  songless: { icon: "🎧", shareRegex: "(?:\\[|^)Songless #(\\d+)" },
  spotle: { icon: "🎤" },
  // genre/regional variants have their own numbering, so they give no number
  lyricle: { icon: "🎶", shareRegex: "^#Lyricle(?: \\w+ #\\d+| #(\\d+))?" },
  poeltl: { icon: "🏀" },
  "immaculate-grid": { icon: "⚾" },
  "guess-the-game": { icon: "🕹️" },
  gamedle: { icon: "👾" },
  loldle: { icon: "⚔️" },
  smashdle: { icon: "🥊" },
  pokedle: { icon: "🔴" },
  squirdle: { icon: "🐢" },
  cosmillion: { icon: "🪐" },
  costcodle: { icon: "🛒" },

  // geography / trivia / wiki
  globle: { icon: "🌍", starter: true },
  // its hashtags are enough without the link; with neither, the text can't be told apart from Globle's and matches nothing
  "globle-capitals": { icon: "🏛️", shareDetect: "globle-capitals\\.com[\\s\\S]*#capitals|#globle\\s+#capitals" },
  worldle: { icon: "🗺️" },
  flagle: { icon: "🚩" },
  tradle: { icon: "🚢" },
  travle: { icon: "🧳", shareRegex: "^#travle(?:_[a-z]{3} #\\d+| #(\\d+))" },
  countryle: { icon: "🌐" },
  statele: { icon: "🇺🇸" },
  geogrid: { icon: "🔳" },
  geoconnections: { icon: "🔗" },
  whentaken: { icon: "📸" },
  wheretaken: { icon: "📷" },
  "wheretaken-us": { icon: "🗽" },
  maptap: { icon: "👆" },
  timeguessr: { icon: "⏳" },
  chronophoto: { icon: "🖼️" },
  historicale: { icon: "📜" },
  hexhunt: { icon: "⬡" },
  "thursday-thirty": { icon: "🗓️", reset: { type: "fixed", tz: "UTC", weekday: 4 } },
  episode: { icon: "📺", reset: { type: "local-midnight", weekday: 1 } },
  "geoguessr-daily": { icon: "🧭" },
  foodguessr: { icon: "🍜" },
  "wiki-game-daily": { icon: "📚", starter: true },
  wikitrivia: { icon: "🃏" },
  redactle: { icon: "⬛" },
  thrice: { icon: "3️⃣" },
  metazooa: { icon: "🦒" },
};

/*
 * How to read a result out of each game's share text (`result`), which way is better, and what the number
 * counts (`unit`). Only games whose documented share text holds a comparable result are listed: no rule,
 * no score. A "high" game must never produce "X/n" (a failed try counts as n+1), so misses map to 0.
 */
const match = (pattern, score = "$1") => ({ type: "match", pattern, score });
const low = (result, unit) => ({ better: "low", result, ...(unit && { unit }) });
const high = (result, unit) => ({ better: "high", result, ...(unit && { unit }) });

const tries = (header, max = 6) => low(match(`${header}([1-${max}X])/${max}(?!\\d)`, `$1/${max}`), "guesses");
const teuteuf = (name) => tries(`^#${name} #\\d+ \\(\\d\\d\\.\\d\\d\\.\\d{4}\\) `);
const linkedin = (name) => low(match(`^${name} (?:#|No\\.)\\s?\\d+ \\| (\\d{1,2}:\\d\\d)(?!\\d)`), "time");
const squares = (pattern) => low({ type: "squares", pattern, size: 6 }, "tries");
const found = (noun) => low(match(`#${noun} #\\d+ in (\\d+) (?:tries|try)`), "tries");
const nytTime = (name) => low(match(`New York Times ${name} Crossword in (\\d{1,2}:\\d\\d(?::\\d\\d)?)`), "time");

const RESULTS = {
  "nyt-wordle": tries("^Wordle [\\d,]+ "),
  "nyt-connections": low({ type: "connections" }, "mistakes"),
  "nyt-connections-sports": low({ type: "connections" }, "mistakes"),
  "nyt-strands": low({ type: "marks", needs: "🟡", mark: "💡" }, "hints"),
  "nyt-mini": nytTime("Mini"),
  "nyt-midi": nytTime("Midi"),
  "nyt-crossword": nytTime("Daily"),
  // Easy, Medium and Hard times are not comparable, so only Hard is read.
  "nyt-pips": low(match("^Pips #\\d+ Hard\\b[^\\n]*\\n\\s*(\\d{1,2}:\\d\\d)"), "time"),
  quordle: low({ type: "quordle" }, "guesses"),
  octordle: low(match("^Score:\\s*(\\d{1,3})\\s*$"), "points"),
  waffle: high({ type: "match", pattern: "^#waffle\\d+ ([0-5X])/5", score: "$1/5", miss: "0" }, "stars"),
  nerdle: tries("^nerdlegame \\d+ "),
  contexto: low(match("contexto\\.me #\\d+ and I got it in (\\d+) guess"), "guesses"),
  semantle: low(match("^Semantle [^\\n]*?✅ (\\d+) guess"), "guesses"),
  phrazle: tries("^Phrazle #?\\d+:? "),
  "bracket-city": low(match("Wrong guesses: (\\d+)"), "wrong"),
  crosswordle: high(match("Crosswordle #?\\d+ ✅ (\\d+) swaps? left"), "swaps left"),
  "clues-by-sam": low(match("#CluesBySam[^\\n]*in less than (\\d+) minutes?"), "min"),
  "linkedin-queens": linkedin("Queens"),
  "linkedin-tango": linkedin("Tango"),
  "linkedin-zip": linkedin("Zip"),
  "linkedin-mini-sudoku": linkedin("Mini Sudoku"),
  "linkedin-pinpoint": linkedin("Pinpoint"),
  "linkedin-crossclimb": linkedin("Crossclimb"),
  "linkedin-patches": linkedin("Patches"),
  "linkedin-wend": linkedin("Wend"),
  "linkedin-sumbreak": linkedin("Sumbreak"),
  magnitudle: high(match("^Score:\\s*(\\d{1,3})\\s*/\\s*500", "$1/500"), "points"),
  krillion: high(match("^Krillion (?:⟲ )?#\\d+ 🦐\\s+(\\d[\\d,]*)(?![\\d,/])"), "points"),
  noillirk: high(match("^(?:Noillirk|Crowdict) #[\\d,]+ · (?:🧍\\s*)?([\\d,]+)/([\\d,]+)", "$1/$2"), "points"),
  // Hard mode is a different puzzle, so only the normal one is read.
  filmlink: low(match("^FilmLink 🎬[\\s\\S]*?^(\\d+) links? ·"), "links"),
  framed: squares("^Framed #\\d+\\s*\\n\\s*🎥([^\\n]*)"),
  episode: squares("^📺([^\\n]*)"),
  "guess-the-game": squares("^🎮([^\\n]*)"),
  lyricle: squares("^#Lyricle(?: #\\d+)?\\s*\\n\\s*([🟥🟩⬜⬛][^\\n]*)"),
  actorle: low(match("Actorle #\\d+: (?:solved in ([1-8])/8|unsolved)", "$1/8"), "guesses"),
  "box-office-game": high({ type: "lines", line: "^([✅❌]) \\d+\\s*$", hit: "✅", size: 5 }, "films"),
  bandle: low(match("^Bandle #\\d+ ([1-9X])/([1-9])(?!\\d)", "$1/$2"), "guesses"),
  songless: low(match("in (\\d+(?:\\.\\d+)?) seconds?[^\\n]*\\[Songless #\\d+\\]"), "seconds"),
  spotle: low({ type: "rows", width: 6 }, "guesses"),
  poeltl: tries("Poeltl #?\\s?\\d+ - ", 8),
  "immaculate-grid": high(match("Immaculate [^\\d\\n]*\\d+ (\\d)/9", "$1/9"), "correct"),
  loldle: found("LoLdle champion"),
  smashdle: found("Smashdle character"),
  pokedle: found("Pok[ée]dle pok[ée]mon"),
  squirdle: tries("^Squirdle Daily \\d+ - ", 8),
  costcodle: tries("^Costcodle(?: Classic| Checkout)? #\\d+ "),
  globle: low(match("^[^\\n\\d=]*= (\\d+)\\s*$"), "guesses"),
  "globle-capitals": low(match("^[^\\n\\d=]*= (\\d+)\\s*$"), "guesses"),
  worldle: teuteuf("Worldle"),
  flagle: teuteuf("Flagle"),
  statele: teuteuf("Statele"),
  tradle: tries("^#Tradle (?:#AprilFoolsDay )?#\\d+ "),
  travle: low(match("^#travle(?:_[a-z]{3})? #\\d+ \\+(\\d+)"), "extra"),
  countryle: low(match("Guessed in (\\d+) (?:tries|try)"), "tries"),
  whentaken: high(match("I scored (\\d{1,4})/1000", "$1/1000"), "points"),
  maptap: high(match("^Final score:\\s*(\\d+)"), "points"),
  timeguessr: high(match("^TimeGuessr #\\d+(?: —)? ([\\d,]+)/50,000", "$1/50,000"), "points"),
  historicale: high(match("Accuracy: (\\d{1,3}%)"), "accuracy"),
  hexhunt: high(match("HexHunt #\\d+ — (\\d+)/1400", "$1/1400"), "points"),
  wikitrivia: high(match("^Score / (\\d+)"), "points"),
  "wiki-game-daily": low(match("⏰ (\\d{1,2}:\\d\\d(?::\\d\\d)?)"), "time"),
  thrice: high(match("^Thrice Game #\\d+ → (\\d+) points?"), "points"),
  metazooa: low(match("figured it out in (\\d+) guess"), "guesses"),
};

const STARTER_NAMES = [/^krillion$/i, /^noillirk$/i, /globle$/i, /wiki game daily/i, /film ?link/i, /puffer/i];

function paywallOf(raw) {
  const s = String(raw ?? "").toLowerCase().trim();
  if (/^subscri/.test(s)) return "subscription";
  if (/^partial|partly free/.test(s)) return "partial";
  if (/^free/.test(s)) return /linkedin login|login required|account required|requires? (a )?(free )?(login|account)/.test(s) ? "account" : "none";
  if (/available to subscribers|possibly paywalled/.test(s)) return "subscription";
  return "none";
}

const clean = (t) => String(t ?? "").replace(/\s*\(.*?\)\s*/g, " ").replace(/\s+/g, " ").trim();

function cadenceOf(raw) {
  const s = String(raw ?? "daily").toLowerCase();
  if (s.includes("week")) return "weekly";
  if (s.includes("multiple") || s.includes("twice")) return "multiple-per-day";
  return "daily";
}

function resetOf(r) {
  if (!r || r.type !== "fixed" || !r.tz) return { type: "local-midnight" };
  const out = { type: "fixed", tz: r.tz };
  if (r.localTime && r.localTime !== "00:00") out.localTime = r.localTime;
  if (r.labelsNextDay) out.labelsNextDay = true;
  if (r.byWeekday) out.byWeekday = r.byWeekday;
  return out;
}

const files = readdirSync(dir).filter((f) => /^games-.*\.json$/.test(f)).sort();
const seen = new Set();
const games = [];
const warnings = [];

for (const f of files) {
  const rows = JSON.parse(readFileSync(join(dir, f), "utf8"));
  for (const g of rows) {
    if (!g?.id || seen.has(g.id)) continue;
    if (g.exclude || /shut ?down|defunct|discontinued|offline/i.test(`${g.status ?? ""}`)) continue;
    seen.add(g.id);
    const o = OVERRIDES[g.id] ?? {};
    if (o.exclude) continue;
    const catKey = String(g.category).toLowerCase().trim();
    const category = CATEGORY_MAP[catKey] ?? CATEGORY_MAP[catKey.split(/[\s/(]+/)[0]] ?? "trivia";
    const epoch = String(g.numbering?.epoch ?? "").slice(0, 10);
    const weekly = cadenceOf(g.cadence) === "weekly";
    const num =
      !weekly && /^\d{4}-\d{2}-\d{2}$/.test(epoch) && Number.isFinite(Number(g.numbering.epochNumber))
        ? { epoch, epochNumber: Number(g.numbering.epochNumber) }
        : undefined;
    let shareRegex = o.shareRegex ?? (g.share?.headerRegex || undefined);
    let shareDetect = o.shareDetect ?? (g.share?.detectRegex || undefined);
    if (shareDetect) {
      try {
        new RegExp(shareDetect, "im");
      } catch {
        shareDetect = undefined;
      }
    }
    if (shareRegex) {
      try {
        new RegExp(shareRegex, "im");
      } catch {
        warnings.push(`bad regex for ${g.id}: ${shareRegex}`);
        shareRegex = undefined;
      }
    }
    const game = {
      id: g.id,
      name: clean(g.name) || g.name,
      url: g.url,
      publisher: o.publisher ?? clean(g.publisher).split(/\s*[.;]\s+|;\s*/)[0].replace(/[.,]$/, "").slice(0, 40),
      category,
      icon: o.icon ?? g.icon ?? "🎯",
      description: g.description,
      cadence: cadenceOf(g.cadence),
      paywall: paywallOf(g.paywall),
      reset: o.reset ?? resetOf(g.reset),
      ...(num && { numbering: num }),
      ...(shareRegex && { shareRegex }),
      ...(shareDetect && { shareDetect }),
      ...((o.starter ?? STARTER_NAMES.some((re) => re.test(g.name))) && { starter: true }),
      ...RESULTS[g.id],
      resetConfidence: /^high/.test(g.reset?.confidence) ? "high" : /^medium/.test(g.reset?.confidence) ? "medium" : "low",
      ...((o.links ?? g.links) && { links: o.links ?? g.links }),
    };
    games.push(game);
  }
}

const out = `// AUTO-GENERATED by scripts/build-catalog.mjs from docs/research/games-*.json — edit those, not this.
import type { Game } from "@/lib/types";

export const GAMES: Game[] = ${JSON.stringify(games, null, 2)};
`;
writeFileSync(join(root, "src/data/games.ts"), out);
console.log(`wrote ${games.length} games from ${files.length} files (${games.filter((g) => g.starter).length} starters)`);
warnings.forEach((w) => console.warn("warn:", w));

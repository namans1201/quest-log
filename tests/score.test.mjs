// Every documented share example (docs/research) must be matched to the right game, number and score.
import "./score-loader.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const { parseShare, puzzleNumber, gameById } = await import("../src/lib/games.ts");
const { parseScoreParts } = await import("../src/lib/score.ts");
const { GAMES } = await import("../src/data/games.ts");

const examples = ["games-geo-trivia", "games-popculture", "games-word-logic"].flatMap((f) =>
  JSON.parse(readFileSync(new URL(`../docs/research/${f}.json`, import.meta.url), "utf8"))
    .filter((g) => g.share?.example)
    .map((g) => [g.id, g.share.example]),
);

/** id → [puzzle number, score]; null = the example doesn't show one (or no comparable result). */
const EXPECTED = {
  "nyt-wordle": [2006, "4/6"], "nyt-connections": [1284, "1/4"], "nyt-strands": [1018, "1"], "nyt-mini": [null, "0:41"],
  "nyt-midi": [null, "4:10"], "nyt-crossword": [null, "12:34"], "nyt-pips": [486, null], "nyt-connections-sports": [814, "0/4"],
  quordle: [1787, "8/9"], octordle: [1787, "66"], waffle: [1790, "5/5"], nerdle: [1792, "3/6"], contexto: [1550, "37"],
  semantle: [1782, "45"], squaredle: [null, null], phrazle: [1261, "3/6"], "bracket-city": [null, "0"], crosswordle: [1487, "4"],
  "clues-by-sam": [null, "8"], "linkedin-queens": [959, "1:42"], "linkedin-tango": [959, "1:42"], "linkedin-zip": [959, "1:42"],
  "linkedin-mini-sudoku": [959, "1:42"], "linkedin-pinpoint": [959, "1:42"], "linkedin-crossclimb": [959, "1:42"],
  "linkedin-patches": [959, "1:42"], "linkedin-wend": [959, "1:42"], "linkedin-sumbreak": [959, "1:42"],
  magnitudle: [133, "412/500"], krillion: [null, null], noillirk: [62, "612/1,000"], filmlink: [null, "3"],
  framed: [1741, "3/6"], episode: [224, "2/6"], actorle: [1350, "4/8"], "box-office-game": [null, "3/5"],
  "plot-thread": [null, null], bandle: [1582, "3/5"], songless: [612, "4"], spotle: [1692, "2"], lyricle: [1697, "3/6"],
  poeltl: [1756, "4/8"], "immaculate-grid": [1353, "6/9"], "guess-the-game": [1677, "3/6"], loldle: [1623, "3"],
  smashdle: [512, "4"], pokedle: [820, "5"], squirdle: [1800, "4/8"], cosmillion: [63, null], costcodle: [1184, "3/6"],
  globle: [null, "3"], "globle-capitals": [null, "2"], worldle: [1790, "3/6"], flagle: [1759, "4/6"], tradle: [1746, "4/6"],
  travle: [1463, "2"], countryle: [1380, "4"], statele: [1470, "2/6"], geogrid: [985, null], whentaken: [1023, "812/1000"],
  wheretaken: [780, null], maptap: [null, "873"], timeguessr: [1294, "38,512/50,000"], historicale: [184, "80%"],
  hexhunt: [120, "1050/1400"], "wiki-game-daily": [null, "01:42"], wikitrivia: [null, "7"], redactle: [1714, null],
  thrice: [1233, "11"], metazooa: [1234, "6"],
};
// Krillion is documented twice, with the score on its own line and on the header line.
const KRILLION = { "#154": [154, "412"], "#153": [153, "420"] };

test("every documented share example", () => {
  for (const [id, text] of examples) {
    const expected = id === "krillion" ? KRILLION[text.match(/#\d+/)[0]] : EXPECTED[id];
    assert.ok(expected, `no expectation for ${id}`);
    const parsed = parseShare(text);
    assert.equal(parsed?.game.id, id);
    assert.deepEqual([parsed.puzzleNumber ?? null, parsed.score ?? null], expected, id);
    // Windows line endings must not change anything
    assert.equal(parseShare(text.replaceAll("\n", "\r\n"))?.score ?? null, expected[1], `${id} (CRLF)`);
  }
});

const score = (text) => parseShare(text)?.score ?? null;

test("failed and partial results", () => {
  assert.equal(score("Wordle 2,006 X/6*\n\n⬛⬛⬛⬛⬛"), "X/6");
  assert.equal(score("Connections\nPuzzle #9\n🟩🟦🟩🟩\n🟨🟨🟪🟨\n🟩🟦🟩🟩\n🟨🟨🟪🟨"), "X/4");
  assert.equal(score("Connections\nPuzzle #9\n🟨🟨🟨🟨\n🟩🟩🟩🟩"), null); // half a grid
  assert.equal(score("Framed #1741\n🎥 🟥 🟥 🟥 🟥 🟥 🟥"), "X/6");
  assert.equal(score("Framed #1741\n🎥 🟥 🟥"), null);
  assert.equal(score("#GuessTheGame #1\n\n🎮 🟩 ⬜ ⬜ ⬜ ⬜ ⬜"), "1/6");
  assert.equal(score("Daily Quordle 1787\n4️⃣🟥\n8️⃣5️⃣"), "X/9");
  assert.equal(score("#waffle1790 X/5\n\n🟩⬛"), "0/5"); // a "higher is better" game never gives X
  assert.equal(score("Actorle #1350: unsolved"), "X/8");
  assert.equal(score("Bandle #1582 x/5\n⬛🟥🟩"), "X/5");
  assert.equal(score("Spotle.io #1692\n\n🟨⬜🟩🟩⬜🟨"), null);
  assert.equal(score("Semantle #1782 ❌ 45 guesses"), null);
  assert.equal(score("I played contexto.me #1550 but I gave up in 37 guesses"), null);
  assert.equal(score("Pips #486 Hard 🔴\n1:16"), "1:16");
});

test("dates and ranks are never read as scores", () => {
  assert.equal(score("I solved the 12/16/2026 New York Times Mini Crossword!"), null);
  assert.equal(score("#Squaredle 12/16 ⭐\nsquaredle.app"), null);
  assert.equal(score("🟩🟩\nScore: 412.3 | Rank: 1,204/55,310\nBoard #985 | ♾️ Mode: Off"), null);
});

test("Globle: Capitals without its link", () => {
  const body = "🌎 Dec 16, 2026 🌍\n🔥 2 | Avg. Guesses: 5.5\n🟥🟩 = 2";
  assert.equal(parseShare(`${body}\n\n#globle #capitals`)?.game.id, "globle-capitals");
  // with neither link nor hashtags it can't be told from Globle, so it matches nothing
  assert.equal(parseShare(body), null);
});

test("puzzle numbers for travle, lyricle and songless", () => {
  assert.equal(parseShare("#travle #1463 +0 ✅").puzzleNumber, 1463);
  assert.equal(parseShare("#travle_usa #900 +1 ✅").puzzleNumber, undefined); // regional numbering differs
  assert.equal(parseShare("#Lyricle #1697\n\n🟩⬜⬜⬜⬜⬜").puzzleNumber, 1697);
  assert.equal(parseShare("Songless #612\n…").puzzleNumber, 612);
  for (const [id, n] of [["travle", 1463], ["lyricle", 1697]]) assert.equal(puzzleNumber(gameById.get(id), "2026-12-16"), n);
});

test("catalog: every readable game has a direction, and every score parses", () => {
  for (const g of GAMES) assert.equal(!!g.result, !!g.better, g.id);
  for (const [id, text] of examples) {
    const parsed = parseShare(text);
    if (!parsed.score) continue;
    assert.ok(parsed.score.length <= 32);
    assert.ok(parseScoreParts(id, parsed.score), `${id}: ${parsed.score}`);
  }
});

test("parseScoreParts", () => {
  const parts = (kind, value, max) => ({ kind, value, max });
  for (const [input, expected] of [
    ["4/6", parts("fraction", 4, 6)], ["X/6", parts("fraction", null, 6)], ["412/500", parts("fraction", 412, 500)],
    ["38,512/50,000", parts("fraction", 38512, 50000)], ["0:41", parts("time", 41, null)], ["1:02:03", parts("time", 3723, null)],
    ["80%", parts("percent", 80, 100)], ["37", parts("number", 37, null)],
    ["12/16/2026", null], ["1:99", null], ["abc", null], ["", null], [undefined, null],
  ]) assert.deepEqual(parseScoreParts("x", input), expected, String(input));
});

test("Noillirk's results are still read after its move to the name Crowdict", () => {
  for (const [text, n, score] of [
    ["Noillirk #62 · 🧍612/1,000\n🟢🟢🟡", 62, "612/1,000"],
    ["Crowdict #69 · 1,612/2,500\n🟢🟢🟡", 69, "1,612/2,500"],
    ["Crowdict #69 · Krillion-style · ★ 900/2,500", 69, undefined], // the "Rare" mode is a different contest
  ]) {
    const got = parseShare(text);
    assert.deepEqual([got?.game.id, got?.puzzleNumber, got?.score], ["noillirk", n, score]);
  }
  assert.equal(puzzleNumber(gameById.get("noillirk"), "2026-12-22"), 69);
});

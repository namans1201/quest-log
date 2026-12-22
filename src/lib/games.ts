import { GAMES } from "@/data/games";
import type { Game, ResultRule } from "./types";
import { parseScoreParts } from "./score";
import { daysBetween, resetInfo } from "./time";

export const gameById = new Map(GAMES.map((g) => [g.id, g]));

export const STARTER_LINEUP = GAMES.filter((g) => g.starter).map((g) => g.id);

export function puzzleNumber(game: Game, day: string): number | null {
  if (!game.numbering) return null;
  return game.numbering.epochNumber + daysBetween(game.numbering.epoch, day);
}

export type ParsedShare = { game: Game; puzzleNumber?: number; score?: string };

const SQUARE = /[🟥🟧🟨🟩🟦🟪🟫⬛⬜]/gu;
/** The squares in a line, or null if it holds anything else. */
function squareRow(line: string): string[] | null {
  const row = line.match(SQUARE);
  return row && !line.replace(SQUARE, "").trim() ? row : null;
}

/** Apply one game's `result` rule. Returns undefined whenever the text doesn't clearly hold the result. */
function readResult(rule: ResultRule, text: string): string | undefined {
  const lines = () => text.split("\n").map((l) => l.trim());
  switch (rule.type) {
    case "match": {
      const m = new RegExp(rule.pattern, "imu").exec(text);
      if (!m) return undefined;
      return rule.score.replace(/\$(\d)/g, (_, i) => {
        const group = m[Number(i)]?.toUpperCase() ?? "X";
        return group === "X" ? (rule.miss ?? "X") : group;
      });
    }
    case "squares": {
      const m = new RegExp(rule.pattern, "imu").exec(text);
      const row = m && squareRow(m[1]);
      if (!row || row.length !== rule.size) return undefined;
      const hit = row.indexOf("🟩");
      return `${hit < 0 ? "X" : hit + 1}/${rule.size}`;
    }
    case "marks":
      return text.includes(rule.needs) ? String(text.split(rule.mark).length - 1) : undefined;
    case "lines": {
      const re = new RegExp(rule.line, "u");
      const found = lines().flatMap((l) => re.exec(l)?.[1] ?? []);
      return found.length === rule.size ? `${found.filter((f) => f === rule.hit).length}/${rule.size}` : undefined;
    }
    case "rows": {
      const rows = lines().flatMap((l) => {
        const row = squareRow(l);
        return row?.length === rule.width ? [row] : [];
      });
      // an unsolved grid gives no number: the number of allowed guesses isn't known
      return rows.at(-1)?.every((c) => c === "🟩") ? String(rows.length) : undefined;
    }
    case "connections": {
      const rows = lines().flatMap((l) => {
        const row = squareRow(l);
        return row?.length === 4 && row.every((c) => "🟨🟩🟦🟪".includes(c)) ? [row] : [];
      });
      const solved = rows.filter((r) => r.every((c) => c === r[0])).length;
      const mistakes = rows.length - solved;
      if (solved === 4 && mistakes < 4) return `${mistakes}/4`;
      return mistakes === 4 && solved < 4 ? "X/4" : undefined;
    }
    case "quordle": {
      // two lines of two boards each: the keycap digit is the guess that solved it, 🟥 = never solved
      const boards = lines().flatMap((l) => (/^(?:[1-9]\u20e3|🟥){2}$/u.test(l) ? [...l.matchAll(/[1-9](?=\u20e3)|🟥/gu)].map((m) => m[0]) : []));
      if (boards.length !== 4) return undefined;
      return `${boards.includes("🟥") ? "X" : Math.max(...boards.map(Number))}/9`;
    }
  }
}

/** The saved score for a pasted result, e.g. "4/6", "X/4", "1:42", "612/1,000". At most 32 characters. */
function extractScore(game: Game, text: string): string | undefined {
  if (!game.result) return undefined;
  // emoji often arrive with an invisible "variation selector" (U+FE0F) after them
  const score = readResult(game.result, text.replace(/\ufe0f/g, "").replace(/\r\n?/g, "\n"));
  return score && parseScoreParts(game.id, score) ? score : undefined;
}

const compiled = (src?: string) => {
  if (!src) return null;
  try {
    return new RegExp(src, "im");
  } catch {
    return null;
  }
};

/** Detect which game a pasted share text belongs to. Strong whole-text detectors win over header patterns. */
export function parseShare(text: string): ParsedShare | null {
  const full = text.trim();
  const head = full.split(/\r?\n/).slice(0, 10).join("\n");
  const hit = (game: Game, m: RegExpMatchArray | null): ParsedShare => {
    const raw = m?.[1]?.replace(/[,.\s]/g, "");
    const n = raw && /^\d+$/.test(raw) ? Number(raw) : undefined;
    return { game, puzzleNumber: n, score: extractScore(game, full) };
  };
  for (const game of GAMES) {
    const det = compiled(game.shareDetect);
    if (det && det.test(full)) return hit(game, compiled(game.shareRegex) && head.match(compiled(game.shareRegex)!));
  }
  for (const game of GAMES) {
    if (game.shareDetect) continue;
    const re = compiled(game.shareRegex);
    const m = re && head.match(re);
    if (m) return hit(game, m);
  }
  return null;
}

export function gameDay(game: Game, now: number) {
  return resetInfo(game.reset, now);
}

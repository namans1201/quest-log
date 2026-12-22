/**
 * Which puzzle day does a pasted result belong to?
 *
 * `diff` is the pasted puzzle number (or date) minus the one expected today, in days.
 * How much a mismatch means depends on how sure the catalog is:
 *  - "exact": numbering and reset time are both checked. 1-7 behind is an earlier day of that game;
 *    anything else is some other day. A game can't be ahead of today's.
 *  - "loose": the number or the reset time is only roughly known, so one off may still be today's puzzle.
 *  - "unverified": the numbering is a guess, so it never rejects a result.
 * Whatever the tier, a number already logged on another day is that day's puzzle.
 */
export type NumberingTrust = "exact" | "loose" | "unverified";

export type PasteDay =
  | { kind: "today" }
  | { kind: "past"; daysAgo: number }
  | { kind: "logged"; on: string }
  | { kind: "other" };

// From the `numbering.confidence` notes in docs/research (the generated catalog only keeps the reset confidence).
const GUESSED = new Set(["lyricle", "immaculate-grid", "linkedin-pinpoint", "linkedin-crossclimb", "wheretaken", "timeguessr"]);
const ROUGH = new Set(["historicale", "thrice", "metazooa", "noillirk", "cinenerdle", "bandle", "loldle", "waffle", "crosswordle"]);

export function numberingTrust(gameId: string, resetConfidence?: string): NumberingTrust {
  if (GUESSED.has(gameId)) return "unverified";
  return ROUGH.has(gameId) || resetConfidence !== "high" ? "loose" : "exact";
}

export function pasteDay({
  diff,
  trust,
  today,
  loggedOn,
}: {
  /** null when the text carries nothing to compare. */
  diff: number | null;
  trust: NumberingTrust;
  today: string;
  /** Day this player already logged the same puzzle number under, if any. */
  loggedOn?: string;
}): PasteDay {
  if (loggedOn && loggedOn !== today) return { kind: "logged", on: loggedOn };
  if (diff === null || diff === 0 || trust === "unverified") return { kind: "today" };
  if (trust === "loose") return Math.abs(diff) <= 1 ? { kind: "today" } : { kind: "other" };
  return diff < 0 && diff >= -7 ? { kind: "past", daysAgo: -diff } : { kind: "other" };
}

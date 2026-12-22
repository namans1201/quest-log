/** Reading a saved score string ("4/6", "0:41", "80%", "37") as comparable numbers. No imports: the server uses it too. */
export type ScoreParts = {
  kind: "fraction" | "number" | "time" | "percent";
  /** null = a failed try ("X/6"). Times are in seconds. */
  value: number | null;
  max: number | null;
};

const NUMBER = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?`;
const FRACTION = new RegExp(`^(X|${NUMBER})/(${NUMBER})$`, "i");
const PLAIN = new RegExp(`^${NUMBER}$`);
const PERCENT = /^(\d+(?:\.\d+)?)%$/;
const TIME = /^(?:(\d{1,2}):([0-5]\d)|(\d{1,3})):([0-5]\d)$/;

const num = (s: string) => Number(s.replace(/,/g, ""));

/**
 * `gameId` is part of the signature so a game can get its own reading later; every format is
 * currently the same for all games.
 */
export function parseScoreParts(gameId: string, score: string | undefined): ScoreParts | null {
  const s = score?.trim();
  if (!s || s.length > 32) return null;
  let m = FRACTION.exec(s);
  if (m) {
    const value = m[1].toUpperCase() === "X" ? null : num(m[1]);
    const max = num(m[2]);
    if (!Number.isFinite(max) || max <= 0 || (value !== null && !Number.isFinite(value))) return null;
    return { kind: "fraction", value, max };
  }
  m = TIME.exec(s);
  if (m) {
    const [, h, mm, onlyMinutes, ss] = m;
    const value = (h === undefined ? Number(onlyMinutes) : Number(h) * 60 + Number(mm)) * 60 + Number(ss);
    return { kind: "time", value, max: null };
  }
  m = PERCENT.exec(s);
  if (m) return { kind: "percent", value: Number(m[1]), max: 100 };
  if (PLAIN.test(s) && Number.isFinite(num(s))) return { kind: "number", value: num(s), max: null };
  return null;
}

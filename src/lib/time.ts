/**
 * Reset-time math, library-free (Intl only).
 *
 * Every game has a reset rule:
 *  - "local-midnight": the new puzzle appears at 00:00 in the player's own time zone (Wordle-style).
 *  - "fixed": the new puzzle appears at `localTime` in a specific IANA zone (e.g. 00:00 America/New_York),
 *    i.e. the same instant for everyone worldwide.
 *
 * A played-record is keyed by the game's own "puzzle day" (YYYY-MM-DD in the game's reset zone),
 * not the player's calendar day, so a game that resets at 05:30 IST is "done" until 05:30 IST.
 */

export type ResetRule =
  | { type: "local-midnight"; weekday?: number }
  | {
      type: "fixed";
      /** Weekly games: only resets on this weekday (0=Sun..6=Sat) of the release date. */
      weekday?: number;
      /** IANA zone the reset is anchored to, e.g. "America/New_York" or "UTC". */
      tz: string;
      /** "HH:MM" wall-clock time in `tz` when the new puzzle goes live. Defaults to "00:00". */
      localTime?: string;
      /** True when a reset in the evening releases the *next* calendar day's puzzle (NYT Crossword at 22:00 ET). */
      labelsNextDay?: boolean;
      /**
       * Per-weekday override of `localTime`, keyed by the weekday (0=Sun..6=Sat) of the puzzle's
       * *label* date. NYT Crossword: Sun/Mon puzzles drop at 18:00 ET the evening before, others 22:00.
       */
      byWeekday?: Partial<Record<0 | 1 | 2 | 3 | 4 | 5 | 6, string>>;
    };

export const userTimeZone = (): string =>
  Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

type Wall = { y: number; m: number; d: number; h: number; mi: number; s: number };

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    fmtCache.set(tz, f);
  }
  return f;
}

/** Wall-clock fields of instant `t` in zone `tz`. */
export function wallClock(t: number, tz: string): Wall {
  const parts = fmt(tz).formatToParts(new Date(t));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { y: get("year"), m: get("month"), d: get("day"), h: get("hour") % 24, mi: get("minute"), s: get("second") };
}

/** Offset (ms) of `tz` from UTC at instant `t`. */
function offsetAt(t: number, tz: string): number {
  const w = wallClock(t, tz);
  return Date.UTC(w.y, w.m - 1, w.d, w.h, w.mi, w.s) - Math.floor(t / 1000) * 1000;
}

/** The UTC instant at which wall-clock y-m-d h:mi occurs in `tz` (DST-safe, two-pass). */
export function zonedToInstant(y: number, m: number, d: number, h: number, mi: number, tz: string): number {
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const first = guess - offsetAt(guess, tz);
  const second = guess - offsetAt(first, tz);
  return second;
}

function parseHM(s = "00:00"): [number, number] {
  const [h, m] = s.split(":").map(Number);
  return [h || 0, m || 0];
}

const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

function addDays(y: number, m: number, d: number, n: number): [number, number, number] {
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return [dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()];
}

type Resolved = {
  tz: string;
  labelsNextDay: boolean;
  /** Reset instant on release date y-m-d (in tz). */
  at: (y: number, m: number, d: number) => number;
};

function resolve(rule: ResetRule, userTz: string): Resolved {
  if (rule.type === "local-midnight")
    return { tz: userTz, labelsNextDay: false, at: (y, m, d) => zonedToInstant(y, m, d, 0, 0, userTz) };
  const { tz, byWeekday } = rule;
  const labelsNextDay = !!rule.labelsNextDay;
  return {
    tz,
    labelsNextDay,
    at: (y, m, d) => {
      let time = rule.localTime;
      if (byWeekday) {
        const label = labelsNextDay ? addDays(y, m, d, 1) : [y, m, d];
        const wd = new Date(Date.UTC(label[0], label[1] - 1, label[2])).getUTCDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6;
        time = byWeekday[wd] ?? time;
      }
      const [h, mi] = parseHM(time);
      return zonedToInstant(y, m, d, h, mi, tz);
    },
  };
}

export type ResetInfo = {
  /** Puzzle day key, YYYY-MM-DD, used to key played-records. */
  day: string;
  /** Instant of the most recent reset. */
  lastReset: number;
  /** Instant of the next reset. */
  nextReset: number;
  /** ms until next reset. */
  remaining: number;
};

export function resetInfo(rule: ResetRule, now: number, userTz = userTimeZone()): ResetInfo {
  const { tz, at, labelsNextDay } = resolve(rule, userTz);
  const w = wallClock(now, tz);
  const today: [number, number, number] = [w.y, w.m, w.d];
  if (rule.weekday !== undefined) {
    const wd = (d: [number, number, number]) => new Date(Date.UTC(d[0], d[1] - 1, d[2])).getUTCDay();
    let d = today;
    for (let i = 0; i < 8 && !(wd(d) === rule.weekday && at(...d) <= now); i++) d = addDays(...d, -1);
    const lastReset = at(...d);
    const nextReset = at(...addDays(...d, 7));
    return { day: ymd(...(labelsNextDay ? addDays(...d, 1) : d)), lastReset, nextReset, remaining: nextReset - now };
  }
  // Find the latest release date whose reset is <= now (check today, then step back).
  let last = today;
  if (at(...today) > now) last = addDays(...today, -1);
  let next = addDays(...last, 1);
  // Weekday schedules can make tomorrow's reset earlier in the day than today's; guard both ways.
  if (at(...next) <= now) {
    last = next;
    next = addDays(...last, 1);
  }
  const lastReset = at(...last);
  const nextReset = at(...next);
  const labelDate = labelsNextDay ? addDays(...last, 1) : last;
  return { day: ymd(...labelDate), lastReset, nextReset, remaining: nextReset - now };
}

/** Whole days between two YYYY-MM-DD keys (b - a). */
export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

export function previousDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return ymd(...addDays(y, m, d, -1));
}

/** "4h 05m", "12m 30s", "45s". */
export function formatRemaining(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${pad(m)}m`;
  if (m > 0) return `${m}m ${pad(sec)}s`;
  return `${sec}s`;
}

/** "HH:MM:SS" countdown. */
export function formatClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** Human description of a reset rule, e.g. "Your midnight" or "00:00 New York (10:30 your time)". */
export function describeReset(rule: ResetRule, now: number, userTz = userTimeZone()): string {
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const weekly = rule.weekday !== undefined ? `Weekly (${DAYS[rule.weekday]}) · ` : "";
  if (rule.type === "local-midnight") return `${weekly}Your local midnight`;
  const info = resetInfo(rule, now, userTz);
  const when = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: rule.tz }).format(new Date(info.nextReset));
  const yours = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", timeZone: userTz }).format(
    new Date(info.nextReset),
  );
  const city = rule.tz === "UTC" ? "UTC" : rule.tz.split("/").pop()!.replace(/_/g, " ");
  return `${weekly}${when} ${city} · ${yours} your time`;
}

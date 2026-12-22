import type { PlayRecord } from "./types";
import { previousDay, ymd, wallClock, userTimeZone } from "./time";

/**
 * Consecutive puzzles cleared, ending with today's (or the one before, if today's isn't cleared yet).
 * `step` is the number of days between puzzles: 7 for weekly games.
 */
export function gameStreak(records: PlayRecord[], playerId: string, gameId: string, today: string, step = 1): number {
  const days = new Set(records.filter((r) => r.playerId === playerId && r.gameId === gameId).map((r) => r.day));
  const back = (d: string) => {
    for (let i = 0; i < step; i++) d = previousDay(d);
    return d;
  };
  let d = days.has(today) ? today : back(today);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = back(d);
  }
  return n;
}

/** Consecutive local calendar days on which the player cleared at least one quest. */
export function dailyStreak(records: PlayRecord[], playerId: string, now: number): number {
  const tz = userTimeZone();
  const toDay = (t: number) => {
    const w = wallClock(t, tz);
    return ymd(w.y, w.m, w.d);
  };
  const days = new Set(records.filter((r) => r.playerId === playerId).map((r) => toDay(r.at)));
  const today = toDay(now);
  let d = days.has(today) ? today : previousDay(today);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = previousDay(d);
  }
  return n;
}

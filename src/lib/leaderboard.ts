/**
 * The leaderboard's data shape (what `ql_leaderboard` in supabase/schema.sql returns), the same numbers
 * computed from the local store for local mode, and the ranking rules the page uses. Pure functions.
 * tests/leaderboard.test.mjs checks them against the SQL: change both together.
 */
import { parseScoreParts, type ScoreParts } from "./score";
import { previousDay } from "./time";
import type { PlayRecord, Player } from "./types";

export type Period = "today" | "week" | "all";
export type Totals = { clears: number; points: number };
export type LeaderPlayer = {
  playerId: string;
  name: string;
  avatar: string;
  color: string;
  today: Totals;
  week: Totals;
  all: Totals;
  /** Points earned the day before. */
  yesterday: number;
  streak: number;
  bestStreak: number;
};
export type LeaderGame = {
  gameId: string;
  playerId: string;
  kind: ScoreParts["kind"];
  today: { score?: string; value?: number };
  week: { plays: number; value?: number };
  all: { plays: number; value?: number };
};
export type Leaderboard = { today: string; players: LeaderPlayer[]; games: LeaderGame[] };

export const POINTS = { clear: 10, bigDay: 20, bigDayClears: 5, streakDay: 5 } as const;

/** Monday of the week holding `day` (YYYY-MM-DD). */
export function weekStart(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** Average rounded to 2 places. */
const average = (values: number[]) =>
  values.length ? Math.round((values.reduce((a, b) => a + b, 0) * 100) / values.length + 1e-7) / 100 : undefined;

/** A player's clears and points for each day they played, oldest first, with their streak lengths. */
function scoreDays(clearsByDay: Map<string, number>) {
  let previous = "";
  let run = 0;
  return [...clearsByDay.keys()].sort().map((day) => {
    const clears = clearsByDay.get(day)!;
    const continues = previous === previousDay(day);
    run = continues ? run + 1 : 1;
    previous = day;
    const points =
      clears * POINTS.clear + (clears >= POINTS.bigDayClears ? POINTS.bigDay : 0) + (continues ? POINTS.streakDay : 0);
    return { day, clears, points, run };
  });
}

export function computeLeaderboard(players: Player[], records: PlayRecord[], today: string): Leaderboard {
  const week = weekStart(today);
  const yesterday = previousDay(today);
  // one record per player, game and day, as in the database
  const unique = new Map<string, PlayRecord>();
  for (const r of records) {
    if (r.day > today) continue;
    const key = `${r.playerId}|${r.gameId}|${r.day}`;
    const old = unique.get(key);
    if (!old || r.at >= old.at) unique.set(key, r);
  }

  const days = new Map<string, Map<string, number>>();
  const results = new Map<string, { record: PlayRecord; kind: ScoreParts["kind"]; value: number }[]>();
  for (const record of unique.values()) {
    let mine = days.get(record.playerId);
    if (!mine) days.set(record.playerId, (mine = new Map()));
    mine.set(record.day, (mine.get(record.day) ?? 0) + 1);

    // only pasted results count on the per-game board
    if (record.shareText === undefined) continue;
    const parts = parseScoreParts(record.gameId, record.score);
    // a failed try (X/6) counts as one worse than the maximum
    const value = parts && (parts.value ?? (parts.max === null ? null : parts.max + 1));
    if (!parts || value === null) continue;
    const key = `${record.gameId}|${record.playerId}|${parts.kind}`;
    let list = results.get(key);
    if (!list) results.set(key, (list = []));
    list.push({ record, kind: parts.kind, value });
  }

  const rows = players.map((p): LeaderPlayer => {
    const scored = scoreDays(days.get(p.id) ?? new Map());
    const total = (from: string): Totals =>
      scored.reduce((t, d) => (d.day >= from ? { clears: t.clears + d.clears, points: t.points + d.points } : t), { clears: 0, points: 0 });
    const last = scored.at(-1);
    return {
      playerId: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      today: total(today),
      week: total(week),
      all: total(""),
      yesterday: scored.find((d) => d.day === yesterday)?.points ?? 0,
      streak: last && last.day >= yesterday ? last.run : 0,
      bestStreak: scored.reduce((best, d) => Math.max(best, d.run), 0),
    };
  });

  const games = [...results.keys()].sort().map((key): LeaderGame => {
    const list = results.get(key)!;
    const [gameId, playerId] = key.split("|");
    const todays = list.filter((x) => x.record.day === today);
    const weeks = list.filter((x) => x.record.day >= week);
    const todayValue = average(todays.map((x) => x.value));
    const weekValue = average(weeks.map((x) => x.value));
    return {
      gameId,
      playerId,
      kind: list[0].kind,
      today: { ...(todays.length && { score: todays[0].record.score }), ...(todayValue !== undefined && { value: todayValue }) },
      week: { plays: weeks.length, ...(weekValue !== undefined && { value: weekValue }) },
      all: { plays: list.length, value: average(list.map((x) => x.value)) },
    };
  });

  return { today, players: rows, games };
}

/* ───────────── ranking ───────────── */

export type Ranked<T> = { rank: number; item: T };

/** Sort by `compare`; items that compare equal share a rank (1, 1, 3). Ties keep a stable name order. */
export function rank<T>(items: readonly T[], compare: (a: T, b: T) => number, name: (item: T) => string): Ranked<T>[] {
  const sorted = [...items].sort((a, b) => compare(a, b) || name(a).localeCompare(name(b)));
  let current = 0;
  return sorted.map((item, i) => {
    if (i === 0 || compare(sorted[i - 1], item) !== 0) current = i + 1;
    return { rank: current, item };
  });
}

export const rankByPoints = (players: LeaderPlayer[], period: Period) =>
  rank(players, (a, b) => b[period].points - a[period].points, (p) => p.name);

export const rankByStreak = (players: LeaderPlayer[]) =>
  rank(players, (a, b) => b.streak - a.streak || b.bestStreak - a.bestStreak, (p) => p.name);

export type GameRow = { player: LeaderPlayer; value: number; plays: number; score?: string };

/** One game's results for a period, best first. Players without a result in it are left out. */
export function rankGame(board: Leaderboard, gameId: string, period: Period, better: "low" | "high"): Ranked<GameRow>[] {
  const byId = new Map(board.players.map((p) => [p.playerId, p]));
  const rows = board.games.flatMap((g): GameRow[] => {
    const player = byId.get(g.playerId);
    const value = g[period].value;
    if (g.gameId !== gameId || !player || value === undefined || value === null) return [];
    return [{ player, value, plays: period === "today" ? 1 : g[period].plays, score: period === "today" ? g.today.score : undefined }];
  });
  return rank(rows, (a, b) => (better === "low" ? a.value - b.value : b.value - a.value), (r) => r.player.name);
}

/** Who topped yesterday (all of them on a tie); empty when nobody scored. */
export function yesterdayChampions(players: LeaderPlayer[]): Set<string> {
  const best = players.reduce((m, p) => Math.max(m, p.yesterday), 0);
  return new Set(best > 0 ? players.filter((p) => p.yesterday === best).map((p) => p.playerId) : []);
}

/** A game's average for display: times as m:ss, everything else as a short number. */
export function formatValue(value: number, kind: ScoreParts["kind"]): string {
  if (kind === "time") {
    const s = Math.round(value);
    const h = Math.floor(s / 3600);
    const mm = Math.floor((s % 3600) / 60);
    const ss = String(s % 60).padStart(2, "0");
    return h ? `${h}:${String(mm).padStart(2, "0")}:${ss}` : `${mm}:${ss}`;
  }
  const n = (Math.round(value * 10) / 10).toLocaleString("en-US");
  return kind === "percent" ? `${n}%` : n;
}

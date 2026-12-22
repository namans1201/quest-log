/**
 * Pure sync logic (no React, no DOM, no fetch) so it can be unit-tested in isolation.
 * Used by src/lib/store.ts in "sync" mode.
 *
 * Model: the server is the source of truth, but local optimistic changes that have not been
 * acknowledged yet (the outbox) always win over a pulled snapshot, and unmarks leave tombstones so
 * a pull can't resurrect a record the user just removed.
 */
import type { Me, Member, PlayRecord, Player, PlayerPatch } from "./types";

export const RECORD_DAYS = 45;
export const TOMBSTONE_TTL_MS = 60 * 86_400_000;

export type Op =
  | { kind: "mark"; record: PlayRecord }
  | { kind: "unmark"; playerId: string; gameId: string; day: string; at: number }
  | { kind: "favorites"; playerId: string; gameIds: string[] }
  | { kind: "addPlayer"; player: Player }
  | { kind: "updatePlayer"; id: string; patch: PlayerPatch }
  | { kind: "removePlayer"; id: string };

export type OutboxItem = { op: Op; tries: number; nextAt: number };

export type ServerSnapshot = {
  players: Player[];
  favorites: Record<string, string[]>;
  records: PlayRecord[];
};

export type LocalSnapshot = {
  records: PlayRecord[];
  /** "playerId|gameId|day" -> time of the unmark. */
  tombstones: Record<string, number>;
};

export const recordKey = (r: { playerId: string; gameId: string; day: string }) => `${r.playerId}|${r.gameId}|${r.day}`;

/** Which player an op concerns (for cleanup when a player is removed). */
function opPlayer(op: Op): string {
  switch (op.kind) {
    case "mark":
      return op.record.playerId;
    case "addPlayer":
      return op.player.id;
    case "updatePlayer":
    case "removePlayer":
      return op.id;
    default:
      return op.playerId;
  }
}

/** Add an op to the outbox, coalescing with earlier ops it supersedes. Returns a new array. */
export function enqueue(items: OutboxItem[], op: Op): OutboxItem[] {
  const fresh: OutboxItem = { op, tries: 0, nextAt: 0 };
  switch (op.kind) {
    case "mark":
    case "unmark": {
      const key = op.kind === "mark" ? recordKey(op.record) : recordKey(op);
      const rest = items.filter(
        (i) =>
          !((i.op.kind === "mark" || i.op.kind === "unmark") && (i.op.kind === "mark" ? recordKey(i.op.record) : recordKey(i.op)) === key),
      );
      return [...rest, fresh];
    }
    case "favorites":
      return [...items.filter((i) => !(i.op.kind === "favorites" && i.op.playerId === op.playerId)), fresh];
    case "addPlayer":
      return [...items.filter((i) => !(i.op.kind === "addPlayer" && i.op.player.id === op.player.id)), fresh];
    case "updatePlayer": {
      const add = items.find((i) => i.op.kind === "addPlayer" && i.op.player.id === op.id);
      if (add && add.op.kind === "addPlayer") {
        // Not created on the server yet: fold the edit into the pending create.
        const player = { ...add.op.player, ...op.patch };
        return items.map((i) => (i === add ? { ...i, op: { kind: "addPlayer" as const, player } } : i));
      }
      const prev = items.find((i) => i.op.kind === "updatePlayer" && i.op.id === op.id);
      if (prev && prev.op.kind === "updatePlayer") {
        const merged: OutboxItem = { op: { kind: "updatePlayer", id: op.id, patch: { ...prev.op.patch, ...op.patch } }, tries: 0, nextAt: 0 };
        return [...items.filter((i) => i !== prev), merged];
      }
      return [...items, fresh];
    }
    case "removePlayer":
      return [...items.filter((i) => opPlayer(i.op) !== op.id), fresh];
  }
}

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * Merge a pulled server snapshot with local state + unacknowledged ops.
 * Last-write-wins per (player, game, day) using `at`; tombstones beat records with an older-or-equal `at`.
 */
export function mergeSnapshot(
  server: ServerSnapshot,
  local: LocalSnapshot,
  ops: Op[],
  now: number,
): { players: Player[]; lineups: Record<string, string[]>; records: PlayRecord[]; tombstones: Record<string, number> } {
  // ── players: server wins, then replay pending admin ops on top ──
  const removed = new Set<string>();
  for (const op of ops) if (op.kind === "removePlayer") removed.add(op.id);
  let players = server.players.filter((p) => !removed.has(p.id));
  for (const op of ops) {
    if (op.kind === "addPlayer" && !removed.has(op.player.id) && !players.some((p) => p.id === op.player.id)) {
      players = [...players, op.player];
    }
  }
  for (const op of ops) {
    if (op.kind === "updatePlayer") players = players.map((p) => (p.id === op.id ? { ...p, ...op.patch } : p));
  }
  const live = new Set(players.map((p) => p.id));

  // ── favourites (lineups): server wins unless a push is pending ──
  const lineups: Record<string, string[]> = {};
  for (const p of players) {
    const pending = [...ops].reverse().find((o) => o.kind === "favorites" && o.playerId === p.id);
    if (pending && pending.kind === "favorites") lineups[p.id] = pending.gameIds;
    else if (server.favorites[p.id]) lineups[p.id] = server.favorites[p.id];
  }

  // ── records ──
  const pendingMarks = new Set<string>();
  for (const op of ops) if (op.kind === "mark") pendingMarks.add(recordKey(op.record));

  const cands = new Map<string, PlayRecord>();
  for (const r of server.records) cands.set(recordKey(r), r);
  for (const r of local.records) {
    const k = recordKey(r);
    if (!pendingMarks.has(k)) continue; // acknowledged earlier + absent on server = deleted elsewhere / pruned
    const s = cands.get(k);
    if (!s || r.at >= s.at) cands.set(k, r);
  }

  const tombstones: Record<string, number> = {};
  for (const [k, t] of Object.entries(local.tombstones)) {
    if (now - t <= TOMBSTONE_TTL_MS) tombstones[k] = t;
  }

  const records: PlayRecord[] = [];
  for (const [k, r] of cands) {
    const t = tombstones[k];
    if (t !== undefined) {
      if (t >= r.at) continue; // unmarked after (or at) the last mark: stays unmarked
      delete tombstones[k]; // a newer mark supersedes the tombstone
    }
    if (live.has(r.playerId)) records.push(r);
  }
  records.sort((a, b) => a.at - b.at || (recordKey(a) < recordKey(b) ? -1 : 1));

  return { players, lineups, records, tombstones };
}

/** Drop records older than the sync window (they are pruned server-side too). */
export function pruneOldRecords(records: PlayRecord[], today: string, days = RECORD_DAYS): PlayRecord[] {
  const [y, m, d] = today.split("-").map(Number);
  const cutoff = new Date(Date.UTC(y, m - 1, d) - days * 86_400_000).toISOString().slice(0, 10);
  const kept = records.filter((r) => r.day >= cutoff);
  return kept.length === records.length ? records : kept;
}

/** Equality helpers so a pull that changes nothing doesn't produce new references. */
export function sameRecords(a: PlayRecord[], b: PlayRecord[]): boolean {
  return a.length === b.length && a.every((r, i) => JSON.stringify(r) === JSON.stringify(b[i]));
}
export const samePlayers = (a: Player[], b: Player[]) =>
  a.length === b.length && a.every((p, i) => p.id === b[i].id && p.name === b[i].name && p.avatar === b[i].avatar && p.color === b[i].color);
export function sameLineups(a: Record<string, string[]>, b: Record<string, string[]>): boolean {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => b[k] && sameList(a[k], b[k]));
}

/* ───────────── identity ───────────── */

/**
 * True when cached data belongs to someone other than the person now signed in. It must then be thrown
 * away before anything is shown or sent. `owner` null = the cache never belonged to anyone.
 */
export function identityChanged(owner: string | null, email: string | null): boolean {
  return owner !== null && owner.toLowerCase() !== (email ?? "").toLowerCase();
}

export const isEmail = (v: string) => v.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v);

/* ───────────── tolerant parsing (localStorage, backups, server answers) ───────────── */

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const entries = (v: unknown) => (isObj(v) ? Object.entries(v) : []);

/** Drops null or malformed players and duplicate ids (the first one wins). */
export function cleanPlayers(v: unknown): Player[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: Player[] = [];
  for (const p of v) {
    if (!isObj(p) || !isStr(p.id) || !p.id || !isStr(p.name) || seen.has(p.id)) continue;
    seen.add(p.id);
    out.push({ id: p.id, name: p.name, avatar: isStr(p.avatar) ? p.avatar : "diver", color: isStr(p.color) ? p.color : "#85CED1" });
  }
  return out;
}

const isRecord = (r: unknown): r is PlayRecord =>
  isObj(r) && isStr(r.playerId) && isStr(r.gameId) && isStr(r.day) && typeof r.at === "number";

export const cleanRecords = (v: unknown): PlayRecord[] => (Array.isArray(v) ? v.filter(isRecord) : []);

export function cleanLineups(v: unknown): Record<string, string[]> {
  return Object.fromEntries(entries(v).filter((e): e is [string, string[]] => Array.isArray(e[1]) && e[1].every(isStr)));
}

export type Pending = Record<string, { gameId: string; day: string; at: number } | undefined>;

export function cleanPending(v: unknown): Pending {
  return Object.fromEntries(
    entries(v).filter(([, p]) => isObj(p) && isStr(p.gameId) && isStr(p.day) && typeof p.at === "number"),
  ) as Pending;
}

export function cleanTombstones(v: unknown): Record<string, number> {
  return Object.fromEntries(entries(v).filter((e): e is [string, number] => typeof e[1] === "number"));
}

function isOp(o: unknown): o is Op {
  if (!isObj(o)) return false;
  switch (o.kind) {
    case "mark":
      return isRecord(o.record);
    case "unmark":
      return isStr(o.playerId) && isStr(o.gameId) && isStr(o.day) && typeof o.at === "number";
    case "favorites":
      return isStr(o.playerId) && Array.isArray(o.gameIds) && o.gameIds.every(isStr);
    case "addPlayer":
      return cleanPlayers([o.player]).length === 1;
    case "updatePlayer":
      return isStr(o.id) && isObj(o.patch);
    case "removePlayer":
      return isStr(o.id);
    default:
      return false;
  }
}

export function cleanOutbox(v: unknown): OutboxItem[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((i): i is OutboxItem => isObj(i) && isOp(i.op))
    .map((i) => ({ op: i.op, tries: typeof i.tries === "number" ? i.tries : 0, nextAt: typeof i.nextAt === "number" ? i.nextAt : 0 }));
}

export function cleanMe(v: unknown): Me | null {
  if (!isObj(v) || typeof v.member !== "boolean") return null;
  return {
    email: isStr(v.email) ? v.email : null,
    member: v.member,
    isAdmin: v.isAdmin === true,
    playerId: isStr(v.playerId) ? v.playerId : null,
  };
}

export function cleanMembers(v: unknown): Member[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((m): m is Record<string, unknown> => isObj(m) && isStr(m.email))
    .map((m) => ({ email: m.email as string, playerId: isStr(m.playerId) ? m.playerId : null, isAdmin: m.isAdmin === true }));
}

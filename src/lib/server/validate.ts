import { AVATAR_IDS, isAvatarId } from "@/config/avatars";
import { GAMES } from "@/data/games";
import type { PlayRecord, Player } from "@/lib/types";

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const bad = (error: string): Result<never> => ({ ok: false, error });

export const MAX_PLAYERS = 16;
export const MAX_NAME = 14;
export const MAX_SHARE_TEXT = 500;
export const MAX_FAVORITES = 200;

const GAME_IDS = new Set(GAMES.map((g) => g.id));
const ID_RE = /^[a-z0-9-]{1,32}$/;
const COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^@\s\u0000-\u001f\u007f]+@[^@\s\u0000-\u001f\u007f]+$/;
/** How far a record's puzzle day may be from today (matches `ql_mark`). */
export const DAYS_BACK = 60;
export const DAYS_AHEAD = 2;

type Obj = Record<string, unknown>;
export const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

export function parseId(v: unknown, what = "id"): Result<string> {
  return typeof v === "string" && ID_RE.test(v) ? ok(v) : bad(`${what} must match [a-z0-9-], 1-32 chars`);
}

export function parseGameId(v: unknown): Result<string> {
  if (typeof v !== "string" || !ID_RE.test(v)) return bad("gameId is invalid");
  return GAME_IDS.has(v) ? ok(v) : bad("unknown gameId");
}

export function parseDay(v: unknown): Result<string> {
  if (typeof v !== "string" || !DAY_RE.test(v)) return bad("day must be YYYY-MM-DD");
  const [y, m, d] = v.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return bad("day is not a real date");
  return ok(v);
}

const dayFrom = (now: number, offset: number) => new Date(now + offset * 86_400_000).toISOString().slice(0, 10);

export function parseEmail(v: unknown): Result<string> {
  if (typeof v !== "string") return bad("email must be a string");
  const email = v.trim().toLowerCase();
  return email.length <= 254 && EMAIL_RE.test(email) && email.isWellFormed() ? ok(email) : bad("email is not valid");
}

export function parseName(v: unknown): Result<string> {
  if (typeof v !== "string") return bad("name must be a string");
  const name = v.trim();
  if (!name) return bad("name is required");
  if (name.length > MAX_NAME) return bad(`name must be at most ${MAX_NAME} characters`);
  if (/[\u0000-\u001f\u007f]/.test(name) || !name.isWellFormed()) return bad("name has control characters");
  return ok(name);
}

export function parseAvatar(v: unknown): Result<string> {
  return isAvatarId(v) ? ok(v) : bad(`avatar must be one of ${AVATAR_IDS.join(", ")}`);
}

export function parseColor(v: unknown): Result<string> {
  return typeof v === "string" && COLOR_RE.test(v) ? ok(v.toUpperCase()) : bad("color must be #RRGGBB");
}

/** Timestamp (ms). Future values are clamped so one wrong device clock can't win every merge forever. */
export function parseAt(v: unknown, now = Date.now()): Result<number> {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) return bad("at must be a non-negative number");
  return ok(Math.min(Math.floor(v), now + 10 * 60_000));
}

export function parsePlayerInput(b: unknown, requireId: boolean): Result<Player> {
  if (!isObj(b)) return bad("body must be a JSON object");
  let id = "";
  if (b.id !== undefined || requireId) {
    const r = parseId(b.id);
    if (!r.ok) return r;
    id = r.value;
  }
  const name = parseName(b.name);
  if (!name.ok) return name;
  const avatar = parseAvatar(b.avatar);
  if (!avatar.ok) return avatar;
  const color = parseColor(b.color);
  if (!color.ok) return color;
  return ok({ id, name: name.value, avatar: avatar.value, color: color.value });
}

export function parsePlayerPatch(b: unknown): Result<Partial<Pick<Player, "name" | "avatar" | "color">>> {
  if (!isObj(b)) return bad("body must be a JSON object");
  const patch: Partial<Pick<Player, "name" | "avatar" | "color">> = {};
  if (b.name !== undefined) {
    const r = parseName(b.name);
    if (!r.ok) return r;
    patch.name = r.value;
  }
  if (b.avatar !== undefined) {
    const r = parseAvatar(b.avatar);
    if (!r.ok) return r;
    patch.avatar = r.value;
  }
  if (b.color !== undefined) {
    const r = parseColor(b.color);
    if (!r.ok) return r;
    patch.color = r.value;
  }
  if (Object.keys(patch).length === 0) return bad("nothing to update (name, avatar or color)");
  return ok(patch);
}

export function parseRecord(b: unknown, now = Date.now()): Result<PlayRecord> {
  if (!isObj(b)) return bad("record must be an object");
  const playerId = parseId(b.playerId, "playerId");
  if (!playerId.ok) return playerId;
  const gameId = parseGameId(b.gameId);
  if (!gameId.ok) return gameId;
  const day = parseDay(b.day);
  if (!day.ok) return day;
  if (day.value < dayFrom(now, -DAYS_BACK) || day.value > dayFrom(now, DAYS_AHEAD)) return bad("day_out_of_range");
  const at = parseAt(b.at, now);
  if (!at.ok) return at;
  const rec: PlayRecord = { playerId: playerId.value, gameId: gameId.value, day: day.value, at: at.value };
  if (b.score !== undefined && b.score !== null) {
    if (typeof b.score !== "string" || b.score.length > 32 || b.score.includes("\0"))
      return bad("score must be a string of at most 32 chars");
    rec.score = b.score.toWellFormed();
  }
  if (b.puzzleNumber !== undefined && b.puzzleNumber !== null) {
    if (typeof b.puzzleNumber !== "number" || !Number.isInteger(b.puzzleNumber) || b.puzzleNumber < 0 || b.puzzleNumber > 10_000_000)
      return bad("puzzleNumber must be a non-negative integer");
    rec.puzzleNumber = b.puzzleNumber;
  }
  if (b.shareText !== undefined && b.shareText !== null) {
    if (typeof b.shareText !== "string" || b.shareText.length > MAX_SHARE_TEXT || b.shareText.includes("\0"))
      return bad(`shareText must be a string of at most ${MAX_SHARE_TEXT} chars`);
    // A client that truncates mid-emoji leaves half a character, which Postgres would reject for ever.
    rec.shareText = b.shareText.toWellFormed();
  }
  return ok(rec);
}

export function parseUnmark(b: unknown, now = Date.now()): Result<{ playerId: string; gameId: string; day: string; at: number }> {
  if (!isObj(b)) return bad("unmark target must be an object");
  const playerId = parseId(b.playerId, "playerId");
  if (!playerId.ok) return playerId;
  const gameId = parseGameId(b.gameId);
  if (!gameId.ok) return gameId;
  const day = parseDay(b.day);
  if (!day.ok) return day;
  const at = b.at === undefined ? ok(now) : parseAt(b.at, now);
  if (!at.ok) return at;
  return ok({ playerId: playerId.value, gameId: gameId.value, day: day.value, at: at.value });
}

/** Favorites: ids must be well-formed; ids of games no longer in the catalogue are dropped, not rejected. */
export function parseFavorites(v: unknown): Result<string[]> {
  if (!Array.isArray(v)) return bad("gameIds must be an array");
  if (v.length > MAX_FAVORITES) return bad(`gameIds has more than ${MAX_FAVORITES} entries`);
  const out: string[] = [];
  for (const g of v) {
    if (typeof g !== "string" || !ID_RE.test(g)) return bad("gameIds contains an invalid id");
    if (GAME_IDS.has(g) && !out.includes(g)) out.push(g);
  }
  return ok(out);
}

export const isValidPlayerId = (v: unknown): v is string => typeof v === "string" && ID_RE.test(v);

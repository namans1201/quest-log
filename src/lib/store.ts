"use client";

import { useSyncExternalStore } from "react";
import type { AuthState, Me, Member, PlayRecord, Player, PlayerPatch } from "./types";
import { DEFAULT_PLAYERS } from "@/config/players";
import {
  cleanLineups,
  cleanMe,
  cleanMembers,
  cleanOutbox,
  cleanPending,
  cleanPlayers,
  cleanRecords,
  cleanTombstones,
  enqueue,
  identityChanged,
  isEmail,
  mergeSnapshot,
  pruneOldRecords,
  recordKey,
  sameLineups,
  samePlayers,
  sameRecords,
  type Op,
  type OutboxItem,
  type ServerSnapshot,
} from "./sync-merge";

/**
 * Client store with two modes, auto-detected from GET /api/config:
 *
 *  - "local": everything lives in localStorage (this device only). No sign-in.
 *  - "sync":  the server is the source of truth and every person signs in with Google. Changes are
 *             optimistic (state + localStorage cache first), pushed in the background through a
 *             persisted outbox with backoff, and merged with pulls (last-write-wins per
 *             player/game/day, unmark tombstones, see ./sync-merge.ts).
 *
 * The cache has an owner (the signed-in email). Every cycle asks the server who we are BEFORE sending
 * anything, and throws the cache and outbox away if the answer is somebody else.
 *
 * `pending` is device-local. `currentPlayerId` is device-local in local mode and always
 * `me.playerId` in sync mode.
 */
export type SyncStatus = "idle" | "syncing" | "synced" | "offline" | "error";

export type State = {
  hydrated: boolean;
  players: Player[];
  currentPlayerId: string | null;
  records: PlayRecord[];
  /** playerId -> ordered gameIds in their lineup. Missing = starter lineup. */
  lineups: Record<string, string[]>;
  /** playerId -> game opened via PLAY and not yet confirmed. */
  pending: Record<string, { gameId: string; day: string; at: number } | undefined>;
  /** "local" until /api/config says the server has sign-in configured. */
  mode: "local" | "sync";
  syncStatus: SyncStatus;
  /** ms epoch of the last successful pull (sync mode). */
  lastSyncedAt: number | null;
  /** Last problem worth showing. Cleared by the next successful sync. */
  syncError: string | null;
  /** Number of local changes not yet confirmed by the server. */
  pendingOps: number;
  /** Sign-in state. In local mode always "local". */
  auth: AuthState;
  me: Me | null;
  /** Allowed emails; empty unless the signed-in person is the admin. */
  members: Member[];
};

export type ActionResult = { ok: true } | { ok: false; error: string };

const KEY = "questlog:v1";
const PULL_EVERY_MS = 2 * 60_000;
const MIN_PULL_GAP_MS = 5_000;
const FLUSH_DEBOUNCE_MS = 250;
const MAX_NAME = 14;

/** Also the server snapshot: no players until we know which mode this deployment is in. */
const empty: State = {
  hydrated: false,
  players: [],
  currentPlayerId: null,
  records: [],
  lineups: {},
  pending: {},
  mode: "local",
  syncStatus: "idle",
  lastSyncedAt: null,
  syncError: null,
  pendingOps: 0,
  auth: "unknown",
  me: null,
  members: [],
};

let state: State = empty;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

// Sync bookkeeping that is persisted but not part of the public State.
let outbox: OutboxItem[] = [];
let tombstones: Record<string, number> = {};
let syncedOnce = false;
/** The email the cached data belongs to. */
let owner: string | null = null;
/** Server revision we last merged (makes idle polls cheap). Null = fetch everything. */
let rev: number | null = null;
/** The first pull after each page load is always a full one (guards against a recreated database). */
let fullPullDone = false;

let loaded = false;
let started = false;
let configKnown = false;
/** There was a saved cache with players in it (so this is not a brand new device). */
let hasCache = false;
/** Bumped when the signed-in identity changes, so answers to older requests are ignored. */
let epoch = 0;

/* ───────────── persistence ───────────── */

type Saved = Partial<Record<keyof State | "outbox" | "tombstones" | "syncedOnce" | "rev" | "owner", unknown>>;

function readSaved(): Saved | null {
  try {
    const v: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "null");
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Saved) : null;
  } catch {
    return null;
  }
}

function load() {
  if (typeof window === "undefined" || loaded) return;
  loaded = true;
  const saved = readSaved();
  hasCache = Array.isArray(saved?.players);
  outbox = cleanOutbox(saved?.outbox);
  tombstones = cleanTombstones(saved?.tombstones);
  syncedOnce = saved?.syncedOnce === true;
  rev = typeof saved?.rev === "number" ? saved.rev : null;
  owner = typeof saved?.owner === "string" ? saved.owner : null;
  if (!saved) {
    state = empty;
    return;
  }
  const mode = saved.mode === "sync" ? "sync" : "local";
  // Changes with no known author must never be sent under whoever signs in next.
  if (mode === "sync" && !owner) outbox = [];
  const me = mode === "sync" ? cleanMe(saved.me) : null;
  const member = !!me?.member;
  state = {
    ...empty,
    players: cleanPlayers(saved.players),
    currentPlayerId: mode === "sync" ? (me?.playerId ?? null) : typeof saved.currentPlayerId === "string" ? saved.currentPlayerId : null,
    records: cleanRecords(saved.records),
    lineups: cleanLineups(saved.lineups),
    pending: cleanPending(saved.pending),
    mode,
    lastSyncedAt: typeof saved.lastSyncedAt === "number" ? saved.lastSyncedAt : null,
    pendingOps: outbox.length,
    me,
    members: cleanMembers(saved.members),
    auth: member ? "member" : configKnown && mode === "local" ? "local" : "unknown",
    // A local cache may be left over from before sign-in was switched on: show it only once we know.
    hydrated: mode === "sync" ? member : configKnown,
  };
}

function persist() {
  // Nothing worth saving on a brand new device until we know the mode.
  if (!configKnown && !hasCache) return;
  const { players, currentPlayerId, records, lineups, pending, mode, lastSyncedAt, me, members } = state;
  try {
    window.localStorage.setItem(
      KEY,
      JSON.stringify({ players, currentPlayerId, records, lineups, pending, mode, lastSyncedAt, me, members, outbox, tombstones, syncedOnce, rev, owner }),
    );
    hasCache = true;
  } catch {
    /* storage full or disabled: keep in memory */
  }
}

function set(fn: (s: State) => State) {
  state = fn(state);
  persist();
  emit();
}

function setOutbox(items: OutboxItem[]) {
  outbox = items;
  set((s) => (s.pendingOps === items.length ? s : { ...s, pendingOps: items.length }));
}

/** Forget everything that belongs to a person (theme and other keys are untouched). */
function forgetData() {
  epoch++;
  outbox = [];
  tombstones = {};
  syncedOnce = false;
  owner = null;
  rev = null;
  state = { ...state, players: [], currentPlayerId: null, records: [], lineups: {}, pending: {}, members: [], me: null, lastSyncedAt: null, pendingOps: 0, syncError: null };
}

/* ───────────── network ───────────── */

type Res = { status: number; body: Record<string, unknown> | null };

/** status 0 = network failure / timeout. */
async function call(method: string, path: string, body?: unknown): Promise<Res> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15_000);
  try {
    const r = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      credentials: "same-origin",
      signal: ctl.signal,
    });
    let json: Record<string, unknown> | null = null;
    try {
      json = (await r.json()) as Record<string, unknown>;
    } catch {
      /* non-JSON body */
    }
    return { status: r.status, body: json };
  } catch {
    return { status: 0, body: null };
  } finally {
    clearTimeout(timer);
  }
}

const ERROR_TEXT: Record<string, string> = {
  signed_out: "You're signed out. Sign in again.",
  not_a_member: "This account doesn't have access.",
  admin_only: "Only the admin can do that.",
  not_your_player: "You can only change your own player.",
  player_exists: "That player already exists.",
  player_not_found: "That player no longer exists.",
  email_in_use: "That email is already linked to another player.",
  too_many_players: "The board is full.",
};

function errText(r: Res): string {
  const e = typeof r.body?.error === "string" ? r.body.error : "";
  if (r.status === 0) return "You seem to be offline. Try again.";
  if (ERROR_TEXT[e]) return ERROR_TEXT[e];
  return e.includes(" ") ? e : `The server refused that (${r.status}).`;
}

function request(op: Op): [string, string, unknown?] {
  switch (op.kind) {
    case "mark":
      return ["POST", "/api/records", { op: "mark", record: op.record }];
    case "unmark":
      return ["POST", "/api/records", { op: "unmark", record: { playerId: op.playerId, gameId: op.gameId, day: op.day, at: op.at } }];
    case "favorites":
      return ["PUT", "/api/favorites", { playerId: op.playerId, gameIds: op.gameIds }];
    case "addPlayer":
      return ["POST", "/api/admin/players", op.player];
    case "updatePlayer":
      return ["PATCH", `/api/admin/players/${encodeURIComponent(op.id)}`, op.patch];
    case "removePlayer":
      return ["DELETE", `/api/admin/players/${encodeURIComponent(op.id)}`];
  }
}

type Verdict = "ok" | "retry" | "drop" | "signed-out" | "not-member";

function classify(op: Op, r: Res): Verdict {
  const s = r.status;
  if (s >= 200 && s < 300) return "ok";
  if (s === 0 || s === 408 || s === 429 || s >= 500) return "retry";
  if (s === 401) return "signed-out";
  if (s === 403 && r.body?.error === "not_a_member") return "not-member";
  if (s === 404 && op.kind === "removePlayer") return "ok"; // already gone
  if (s === 409 && op.kind === "addPlayer" && r.body?.error === "player_exists") return "ok"; // idempotent re-send
  return "drop";
}

/* ───────────── sync engine ───────────── */

let chain: Promise<unknown> = Promise.resolve();
/** Runs sync work strictly one at a time so a pull never overlaps a push. */
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const p = chain.then(fn, fn);
  chain = p.catch(() => undefined);
  return p;
}

let flushTimer: ReturnType<typeof setTimeout> | undefined;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let lastPullAt = 0;
/** Changes the server refused, so whoever made them can say so next to the action. */
let dropSeq = 0;
let drops: { seq: number; message: string }[] = [];

function scheduleFlush() {
  if (state.mode !== "sync") return;
  clearTimeout(flushTimer);
  flushTimer = setTimeout(() => void exclusive(() => cycle(false)), FLUSH_DEBOUNCE_MS);
}

function scheduleRetry() {
  clearTimeout(retryTimer);
  if (!outbox.length) return;
  const next = Math.min(...outbox.map((i) => i.nextAt));
  retryTimer = setTimeout(() => void exclusive(() => cycle(false)), Math.max(500, next - Date.now()));
}

const setStatus = (syncStatus: SyncStatus, syncError?: string | null) =>
  set((s) =>
    s.syncStatus === syncStatus && (syncError === undefined || s.syncError === syncError)
      ? s
      : { ...s, syncStatus, syncError: syncError === undefined ? s.syncError : syncError },
  );

/** 401: keep the cache and the unsent changes for when the same person signs back in. */
function becomeSignedOut() {
  rev = null;
  set((s) => ({ ...s, auth: "signed-out", me: null, currentPlayerId: null, members: [], hydrated: true, syncStatus: "idle", syncError: null }));
}

/** Access was removed (or never given): hide the household's data; unsent changes stay with their owner. */
function becomeNotMember(email: string | null) {
  rev = null;
  // Data from before sign-in existed (no owner yet) is left alone so a later member can upload it.
  const wipe = owner !== null;
  set((s) => ({
    ...s,
    auth: "not-member",
    me: { email, member: false, isAdmin: false, playerId: null },
    currentPlayerId: null,
    players: wipe ? [] : s.players,
    records: wipe ? [] : s.records,
    lineups: wipe ? {} : s.lineups,
    members: [],
    hydrated: true,
    syncStatus: "idle",
    syncError: null,
  }));
}

type FlushResult = "ok" | "offline" | "error" | "signed-out" | "not-member" | "stale";

// Compared by content: another tab's save may have replaced the objects while a request was under way.
const sameOp = (a: OutboxItem, b: OutboxItem) => a === b || JSON.stringify(a.op) === JSON.stringify(b.op);
const without = (item: OutboxItem) => outbox.filter((i) => !sameOp(i, item));

async function flush(): Promise<FlushResult> {
  const at = epoch;
  let result: FlushResult = "ok";
  while (outbox.length) {
    const item = outbox.find((i) => i.nextAt <= Date.now());
    if (!item) {
      result = "error";
      break;
    }
    const [method, path, body] = request(item.op);
    const res = await call(method, path, body);
    if (at !== epoch) return "stale";
    const verdict = classify(item.op, res);
    if (verdict === "ok") {
      setOutbox(without(item));
    } else if (verdict === "drop") {
      drops = [...drops.slice(-19), { seq: ++dropSeq, message: errText(res) }];
      setOutbox(without(item));
    } else if (verdict === "signed-out") {
      becomeSignedOut();
      return verdict;
    } else if (verdict === "not-member") {
      becomeNotMember(state.me?.email ?? owner);
      return verdict;
    } else {
      const tries = item.tries + 1;
      const nextAt = Date.now() + Math.min(60_000, 2_000 * 2 ** (tries - 1));
      // Back off this item; the retry timer (and focus/online/interval) will try again.
      setOutbox(outbox.map((i) => (sameOp(i, item) ? { ...i, tries, nextAt } : i)));
      result = res.status === 0 ? "offline" : "error";
      scheduleRetry();
      break;
    }
  }
  return result;
}

function validSnapshot(b: Record<string, unknown> | null): ServerSnapshot | null {
  if (!b || !Array.isArray(b.players) || !Array.isArray(b.records) || typeof b.favorites !== "object" || b.favorites === null) return null;
  return { players: cleanPlayers(b.players), records: cleanRecords(b.records), favorites: cleanLineups(b.favorites) };
}

type PullResult = "ok" | "offline" | "error" | "signed-out" | "not-member" | "stale";

/** Ask who we are and what is new. Never sends local changes. */
async function pull(): Promise<PullResult> {
  const at = epoch;
  const res = await call("GET", syncedOnce && fullPullDone && rev !== null ? `/api/state?rev=${rev}` : "/api/state");
  if (at !== epoch) return "stale";
  if (res.status === 401) {
    becomeSignedOut();
    return "signed-out";
  }
  if (res.status === 403 && res.body?.error === "not_a_member") {
    becomeNotMember(state.me?.email ?? owner);
    return "not-member";
  }
  if (res.status === 0) return "offline";
  const me = res.status === 200 ? cleanMe(res.body?.me) : null;
  if (!me) return "error";

  // Somebody else is signed in now: throw the old data away before anything can be sent.
  if (identityChanged(owner, me.email)) {
    forgetData();
    set((s) => ({ ...s, auth: "unknown", hydrated: false }));
    return pull();
  }
  if (!me.member) {
    becomeNotMember(me.email);
    return "not-member";
  }

  const now = Date.now();
  if (res.body?.unchanged === true) {
    // Nothing changed on the server since our last merge; unsent changes are untouched.
    lastPullAt = now;
    owner = me.email;
    set((s) => ({ ...s, auth: "member", me, currentPlayerId: me.playerId, lastSyncedAt: now, hydrated: true }));
    return "ok";
  }
  const snap = validSnapshot(res.body);
  if (!snap) return "error";
  lastPullAt = now;
  rev = typeof res.body?.rev === "number" ? res.body.rev : null;
  fullPullDone = true;

  // First sync after this device was used before sign-in existed: upload what only exists here.
  if (!syncedOnce) {
    const today = new Date(now).toISOString().slice(0, 10);
    const mine = new Set(snap.players.map((p) => p.id).filter((id) => me.isAdmin || id === me.playerId));
    let items = outbox;
    if (owner === null) {
      for (const r of pruneOldRecords(state.records, today)) if (mine.has(r.playerId)) items = enqueue(items, { kind: "mark", record: r });
      for (const [pid, ids] of Object.entries(state.lineups))
        if (mine.has(pid) && !snap.favorites[pid]) items = enqueue(items, { kind: "favorites", playerId: pid, gameIds: ids });
    }
    syncedOnce = true;
    outbox = items;
  }
  owner = me.email;

  const merged = mergeSnapshot(
    snap,
    { records: state.records, tombstones },
    outbox.map((i) => i.op),
    now,
  );
  tombstones = merged.tombstones;

  set((s) => {
    const players = samePlayers(s.players, merged.players) ? s.players : merged.players;
    const records = sameRecords(s.records, merged.records) ? s.records : merged.records;
    const lineups = sameLineups(s.lineups, merged.lineups) ? s.lineups : merged.lineups;
    const alive = new Set(players.map((p) => p.id));
    // A player that is being deleted can't stay selected.
    const playerId = me.playerId && alive.has(me.playerId) ? me.playerId : null;
    let pending = s.pending;
    if (Object.keys(pending).some((k) => !alive.has(k))) {
      pending = Object.fromEntries(Object.entries(pending).filter(([k]) => alive.has(k)));
    }
    const members = me.isAdmin ? cleanMembers(res.body?.members) : [];
    return {
      ...s,
      players,
      records,
      lineups,
      pending,
      members,
      me: { ...me, playerId },
      currentPlayerId: playerId,
      auth: "member",
      lastSyncedAt: now,
      pendingOps: outbox.length,
      hydrated: true,
    };
  });
  return "ok";
}

/** One sync cycle: check who we are (and pull), then push the outbox. */
async function cycle(doPull: boolean): Promise<void> {
  if (state.mode !== "sync") return;
  if (!doPull && !outbox.length) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    setStatus("offline");
    return;
  }
  const before = dropSeq;
  setStatus("syncing");
  let result: PullResult | FlushResult = await pull();
  if (result === "ok" && outbox.length) result = await flush();
  // A refused change left optimistic state behind: fetch everything again to undo it.
  if (dropSeq !== before && result !== "signed-out" && result !== "not-member" && result !== "stale") {
    rev = null;
    await pull();
  }
  if (result === "signed-out" || result === "not-member" || result === "stale") return;
  if (result === "ok") setStatus("synced", dropSeq === before ? null : drops[drops.length - 1].message);
  else setStatus(result);
}

function syncNowInternal(force = false): Promise<void> {
  if (!force && Date.now() - lastPullAt < MIN_PULL_GAP_MS) return Promise.resolve();
  return exclusive(() => cycle(true));
}

/** Push now, ignoring backoff (someone is waiting for the answer). Only call inside `exclusive`. */
async function flushNow(): Promise<void> {
  outbox = outbox.map((i) => ({ ...i, nextAt: 0 }));
  await cycle(false);
}

/* ───────────── lifecycle ───────────── */

function finishHydration() {
  if (state.hydrated) return;
  set((s) => ({ ...s, hydrated: true, auth: s.auth === "unknown" && configKnown && s.mode === "local" ? "local" : s.auth }));
}

let configTries = 0;
let configTimer: ReturnType<typeof setTimeout> | undefined;
let booting: Promise<void> | null = null;

function bootstrap(): Promise<void> {
  booting ??= runBootstrap().finally(() => {
    booting = null;
  });
  return booting;
}

async function runBootstrap() {
  load();
  clearTimeout(configTimer);
  const res = await call("GET", "/api/config");
  const mode = res.status === 200 ? (res.body?.mode === "sync" ? "sync" : res.body?.mode === "local" ? "local" : null) : null;
  if (!mode) {
    // Couldn't tell (offline / server hiccup): show what this device already has, try again later.
    if (hasCache && state.mode === "local") set((s) => ({ ...s, hydrated: true, auth: "local" }));
    else if (hasCache) finishHydration();
    else set((s) => ({ ...s, syncStatus: "offline" }));
    configTimer = setTimeout(() => void bootstrap(), Math.min(30_000, 3_000 * 2 ** configTries++));
    return;
  }
  configKnown = true;
  configTries = 0;
  if (mode === "local") {
    outbox = [];
    const players = hasCache ? state.players : DEFAULT_PLAYERS;
    set((s) => ({ ...s, players, mode: "local", auth: "local", me: null, members: [], syncStatus: "idle", syncError: null, pendingOps: 0, hydrated: true }));
    return;
  }
  // Coming from local mode: those players mean nothing here (their records may still be uploaded).
  if (state.mode === "local") {
    outbox = [];
    state = { ...state, players: [], currentPlayerId: null, pendingOps: 0 };
  }
  set((s) => ({ ...s, mode: "sync", syncStatus: "syncing", auth: s.auth === "local" ? "unknown" : s.auth }));
  await exclusive(() => cycle(true));
  finishHydration();
}

function onWake() {
  if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
  if (!configKnown) void bootstrap();
  else if (state.mode === "sync") void syncNowInternal();
}

/** Another tab saved or cleared the cache. */
function onStorage(e: StorageEvent) {
  if (e.key !== KEY && e.key !== null) return;
  const saved = readSaved();
  if (state.mode === "local") {
    if (!saved) return;
    loaded = false;
    load();
    emit();
    return;
  }
  const theirs = typeof saved?.owner === "string" ? saved.owner : null;
  if (!saved) {
    // Signed out over there.
    forgetData();
    state = { ...state, auth: "unknown", hydrated: false, syncStatus: "idle" };
    emit();
    void syncNowInternal(true).then(finishHydration);
  } else if (theirs && theirs !== owner) {
    // Signed in as somebody else over there. Take over their cache (never write ours back over it).
    epoch++;
    loaded = false;
    load();
    emit();
    void syncNowInternal(true).then(finishHydration);
  } else if (theirs) {
    // Same person: the saved copy is shared, so carry on from it. Keeping our own instead would erase the
    // other tab's unsent changes the next time we save.
    outbox = cleanOutbox(saved.outbox);
    tombstones = cleanTombstones(saved.tombstones);
    state = { ...state, pending: cleanPending(saved.pending), pendingOps: outbox.length };
    if (cleanMe(saved.me)?.member && state.auth === "member") {
      rev = typeof saved.rev === "number" ? saved.rev : null;
      state = {
        ...state,
        players: cleanPlayers(saved.players),
        records: cleanRecords(saved.records),
        lineups: cleanLineups(saved.lineups),
        members: cleanMembers(saved.members),
      };
      emit();
    } else {
      // Signed out, back in, or removed over there: ask the server where we stand.
      emit();
      void syncNowInternal(true);
    }
  }
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  void bootstrap();
  window.addEventListener("storage", onStorage);
  window.addEventListener("focus", onWake);
  window.addEventListener("online", () => {
    if (!configKnown) void bootstrap();
    else if (state.mode === "sync") void syncNowInternal(true);
  });
  document.addEventListener("visibilitychange", onWake);
  window.setInterval(() => {
    if (document.visibilityState !== "visible") return;
    if (!configKnown) void bootstrap();
    else if (state.mode === "sync") void syncNowInternal(true);
  }, PULL_EVERY_MS);
  // Don't keep a local-mode device waiting on a slow server.
  window.setTimeout(() => {
    if (!configKnown && hasCache && state.mode === "local") finishHydration();
  }, 6_000);
}

function subscribe(l: () => void) {
  load();
  listeners.add(l);
  start();
  // Notify once after hydrating from storage.
  queueMicrotask(l);
  return () => {
    listeners.delete(l);
  };
}

export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => select(state),
    () => select(empty),
  );
}

/* ───────────── actions ───────────── */

const isSync = () => state.mode === "sync";

/** Push an op through the outbox (sync mode only) and kick off a background flush. */
function push(op: Op) {
  if (!isSync()) return;
  setOutbox(enqueue(outbox, op));
  scheduleFlush();
}

const cleanName = (n: string) => n.trim().slice(0, MAX_NAME);

type Backup = Pick<State, "players" | "currentPlayerId" | "records" | "lineups" | "pending">;

function sanitizeBackup(parsed: unknown): Partial<Backup> {
  if (typeof parsed !== "object" || parsed === null) throw new Error("Not a QuestLog backup");
  const p = parsed as Record<string, unknown>;
  const out: Partial<Backup> = {};
  if (Array.isArray(p.players)) out.players = cleanPlayers(p.players).map((x) => ({ ...x, name: cleanName(x.name) }));
  if (Array.isArray(p.records)) out.records = cleanRecords(p.records);
  if (p.lineups && typeof p.lineups === "object") out.lineups = cleanLineups(p.lineups);
  if (p.currentPlayerId === null || typeof p.currentPlayerId === "string") out.currentPlayerId = p.currentPlayerId as string | null;
  if (p.pending && typeof p.pending === "object") out.pending = cleanPending(p.pending);
  return out;
}

/**
 * Admin email changes are not optimistic: push what is waiting (the player may not exist on the
 * server yet), call the API, then pull.
 */
function memberCall(method: "POST" | "DELETE", body: { email: string; playerId?: string }): Promise<ActionResult> {
  if (!isSync()) return Promise.resolve({ ok: false, error: "Sign-in isn't switched on for this site." });
  const email = body.email.trim().toLowerCase();
  if (!isEmail(email)) return Promise.resolve({ ok: false, error: "Enter a valid email" });
  return exclusive(async (): Promise<ActionResult> => {
    await flushNow();
    if (state.auth !== "member") return { ok: false, error: ERROR_TEXT.signed_out };
    if (outbox.some((i) => i.op.kind === "addPlayer" && i.op.player.id === body.playerId))
      return { ok: false, error: "That player hasn't been saved to the server yet. Try again when you're online." };
    const res = await call(method, "/api/admin/members", { ...body, email });
    if (res.status === 401) becomeSignedOut();
    const ok = res.status >= 200 && res.status < 300;
    rev = null;
    if (res.status !== 0 && res.status !== 401) await pull();
    if (ok) return { ok: true };
    if (res.status === 409) {
      const pid = state.members.find((m) => m.email === email)?.playerId;
      const name = state.players.find((p) => p.id === pid)?.name;
      return { ok: false, error: `That email is already linked to ${name ?? "another player"}` };
    }
    return { ok: false, error: res.status === 400 ? "Enter a valid email" : errText(res) };
  });
}

export const actions = {
  choosePlayer(id: string | null) {
    if (isSync()) return; // you are whoever you signed in as
    set((s) => ({ ...s, currentPlayerId: id }));
  },
  addPlayer(p: Player) {
    if (state.players.some((x) => x.id === p.id)) return;
    const player = { ...p, name: cleanName(p.name) };
    set((s) => ({ ...s, players: [...s.players, player], currentPlayerId: s.mode === "sync" ? s.currentPlayerId : player.id }));
    push({ kind: "addPlayer", player });
  },
  /** Rename / re-skin a player. In sync mode this goes through the admin API. */
  updatePlayer(id: string, patch: PlayerPatch) {
    const clean: PlayerPatch = { ...patch };
    if (clean.name !== undefined) {
      clean.name = cleanName(clean.name);
      if (!clean.name) delete clean.name;
    }
    if (Object.keys(clean).length === 0 || !state.players.some((p) => p.id === id)) return;
    set((s) => ({ ...s, players: s.players.map((p) => (p.id === id ? { ...p, ...clean } : p)) }));
    push({ kind: "updatePlayer", id, patch: clean });
  },
  /** Delete a player and all their records/lineup. In sync mode this goes through the admin API. */
  removePlayer(id: string) {
    if (!state.players.some((p) => p.id === id)) return;
    set((s) => {
      const lineups = { ...s.lineups };
      delete lineups[id];
      const pending = { ...s.pending };
      delete pending[id];
      return {
        ...s,
        players: s.players.filter((p) => p.id !== id),
        records: s.records.filter((r) => r.playerId !== id),
        lineups,
        pending,
        currentPlayerId: s.currentPlayerId === id ? null : s.currentPlayerId,
        me: s.me?.playerId === id ? { ...s.me, playerId: null } : s.me,
        // Their emails lose access with them; the admin's own just loses the player link.
        members: s.members.filter((m) => m.playerId !== id || m.isAdmin).map((m) => (m.playerId === id ? { ...m, playerId: null } : m)),
      };
    });
    push({ kind: "removePlayer", id });
  },
  setLineup(playerId: string, gameIds: string[]) {
    set((s) => ({ ...s, lineups: { ...s.lineups, [playerId]: gameIds } }));
    push({ kind: "favorites", playerId, gameIds });
  },
  markPlayed(rec: PlayRecord) {
    if (isSync()) delete tombstones[recordKey(rec)];
    set((s) => ({
      ...s,
      records: [
        ...s.records.filter((r) => !(r.playerId === rec.playerId && r.gameId === rec.gameId && r.day === rec.day)),
        rec,
      ],
      pending:
        s.pending[rec.playerId]?.gameId === rec.gameId ? { ...s.pending, [rec.playerId]: undefined } : s.pending,
    }));
    push({ kind: "mark", record: rec });
  },
  unmark(playerId: string, gameId: string, day: string) {
    const existing = state.records.find((r) => r.playerId === playerId && r.gameId === gameId && r.day === day);
    // Must be later than the record's own `at` so last-write-wins lets the removal through.
    const at = Math.max(Date.now(), (existing?.at ?? 0) + 1);
    if (isSync()) tombstones[recordKey({ playerId, gameId, day })] = at;
    set((s) => ({
      ...s,
      records: s.records.filter((r) => !(r.playerId === playerId && r.gameId === gameId && r.day === day)),
    }));
    push({ kind: "unmark", playerId, gameId, day, at });
  },
  setPending(playerId: string, p: State["pending"][string]) {
    set((s) => ({ ...s, pending: { ...s.pending, [playerId]: p } }));
  },
  /** Sync mode: push the outbox and pull now. Resolves when done. No-op in local mode. */
  syncNow(): Promise<void> {
    if (!configKnown) return bootstrap();
    return isSync() ? syncNowInternal(true) : Promise.resolve();
  },
  /**
   * Call right after a change to learn what happened to it: `error` = the server refused it,
   * `waiting` = not uploaded yet.
   */
  confirmSync(): Promise<{ error: string | null; waiting: boolean }> {
    if (!isSync()) return Promise.resolve({ error: null, waiting: false });
    const since = dropSeq;
    return exclusive(async () => {
      await flushNow();
      return { error: drops.find((d) => d.seq > since)?.message ?? null, waiting: outbox.length > 0 };
    });
  },
  /** Full page load on purpose: the sign-in route answers with a redirect to Google. */
  signIn(next = "/"): void {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/auth/login?next=${encodeURIComponent(next)}`);
  },
  /** Saves waiting changes, ends the session, then removes this person's data from the device. */
  signOut(): Promise<void> {
    return exclusive(async () => {
      if (!isSync()) return;
      await flushNow();
      const res = await call("POST", "/auth/signout");
      if (res.status < 200 || res.status >= 300) {
        set((s) => ({ ...s, syncError: res.status === 0 ? "Couldn't sign out: you seem to be offline." : "Couldn't sign out. Try again." }));
        return;
      }
      clearTimeout(flushTimer);
      clearTimeout(retryTimer);
      forgetData();
      try {
        window.localStorage.removeItem(KEY);
      } catch {
        /* storage disabled */
      }
      hasCache = false;
      state = { ...state, auth: "signed-out", syncStatus: "idle", hydrated: true };
      emit();
    });
  },
  linkEmail(email: string, playerId: string): Promise<ActionResult> {
    return memberCall("POST", { email, playerId });
  },
  unlinkEmail(email: string): Promise<ActionResult> {
    return memberCall("DELETE", { email });
  },
  exportJSON(): string {
    const { players, currentPlayerId, records, lineups, pending } = state;
    return JSON.stringify({ players, currentPlayerId, records, lineups, pending }, null, 2);
  },
  importJSON(json: string) {
    const data = sanitizeBackup(JSON.parse(json));
    if (!isSync()) {
      set((s) => ({ ...s, ...data, hydrated: true }));
      return;
    }
    // Sync mode: restore additively. Missing players are re-created, records merge by newest `at`,
    // and everything is pushed to the server through the outbox.
    const today = new Date().toISOString().slice(0, 10);
    let items = outbox;
    const admin = !!state.me?.isAdmin;
    const known = new Set(state.players.map((p) => p.id));
    const newPlayers = admin ? (data.players ?? []).filter((p) => !known.has(p.id)) : [];
    for (const p of newPlayers) items = enqueue(items, { kind: "addPlayer", player: p });
    // Only the admin may write for other players.
    const alive = new Set([...known, ...newPlayers.map((p) => p.id)].filter((id) => admin || id === state.me?.playerId));
    const byKey = new Map(state.records.map((r) => [recordKey(r), r]));
    for (const r of pruneOldRecords(data.records ?? [], today)) {
      if (!alive.has(r.playerId)) continue;
      const k = recordKey(r);
      const cur = byKey.get(k);
      if (cur && cur.at >= r.at) continue;
      byKey.set(k, r);
      delete tombstones[k];
      items = enqueue(items, { kind: "mark", record: r });
    }
    const lineups = { ...state.lineups };
    for (const [pid, ids] of Object.entries(data.lineups ?? {})) {
      if (!alive.has(pid)) continue;
      lineups[pid] = ids;
      items = enqueue(items, { kind: "favorites", playerId: pid, gameIds: ids });
    }
    set((s) => ({ ...s, players: [...s.players, ...newPlayers], records: [...byKey.values()], lineups }));
    setOutbox(items);
    scheduleFlush();
  },
};

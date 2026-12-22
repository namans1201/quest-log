"use client";

import { useEffect, useMemo, useState } from "react";
import { computeLeaderboard, type Leaderboard } from "@/lib/leaderboard";
import { useStore } from "@/lib/store";
import { ymd } from "@/lib/time";
import { useTick } from "@/lib/useNow";

const REFRESH_MS = 60_000;
const MIN_GAP_MS = 5_000;

const localDay = (now: number) => {
  const d = new Date(now);
  return ymd(d.getFullYear(), d.getMonth() + 1, d.getDate());
};

type Problem = "offline" | "signed-out" | "not-member" | null;
type Remote = { owner: string; data: Leaderboard | null; problem: Problem };

/** The last answer, kept while the app is open so coming back (or going offline) still shows it. */
let cache: Remote | null = null;

export type LeaderboardState = {
  status: "loading" | "signed-out" | "not-member" | "offline" | "ready";
  data: Leaderboard | null;
  /** Showing an older answer because the last request failed. */
  stale: boolean;
  /** The viewer's player, highlighted in the tables. */
  meId: string | null;
  local: boolean;
};

export function useLeaderboard(): LeaderboardState {
  const auth = useStore((s) => s.auth);
  const mode = useStore((s) => s.mode);
  const hydrated = useStore((s) => s.hydrated);
  const me = useStore((s) => s.me);
  const players = useStore((s) => s.players);
  const records = useStore((s) => s.records);
  const current = useStore((s) => s.currentPlayerId);
  /** The viewer's date. Re-renders only when it changes, so midnight is picked up. */
  const today = useTick((now) => (now === null ? null : localDay(now)));

  const local = auth === "local";
  // "unknown" + sync: the store couldn't reach the server, so ask anyway and report what happens.
  const remoteOn = auth === "member" || (auth === "unknown" && mode === "sync");
  const owner = me?.email ?? "";
  const [remote, setRemote] = useState<Remote | null>(null);

  useEffect(() => {
    if (!remoteOn || !today) return;
    let alive = true;
    let timer = 0;
    let asked = 0;
    const request = new AbortController();

    const keep = (next: (old: Leaderboard | null) => Remote) => {
      if (!alive) return;
      cache = next(cache && (cache.owner === owner || !owner) ? cache.data : null);
      setRemote(cache);
    };
    const load = async () => {
      asked = Date.now();
      try {
        const res = await fetch(`/api/leaderboard?today=${today}`, { cache: "no-store", signal: request.signal });
        if (res.status === 401) return keep(() => ({ owner, data: null, problem: "signed-out" }));
        if (res.status === 403) return keep(() => ({ owner, data: null, problem: "not-member" }));
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as Leaderboard;
        keep(() => ({ owner, data, problem: null }));
      } catch {
        keep((old) => ({ owner, data: old, problem: "offline" }));
      }
    };
    const wake = () => {
      window.clearInterval(timer);
      if (document.visibilityState !== "visible") return;
      if (Date.now() - asked > MIN_GAP_MS) void load();
      timer = window.setInterval(() => void load(), REFRESH_MS);
    };

    wake();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    window.addEventListener("online", wake);
    return () => {
      alive = false;
      request.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
      window.removeEventListener("online", wake);
    };
  }, [remoteOn, today, owner]);

  const computed = useMemo(
    () => (local && hydrated && today ? computeLeaderboard(players, records, today) : null),
    [local, hydrated, today, players, records],
  );

  if (local) return { status: computed ? "ready" : "loading", data: computed, stale: false, meId: current, local };

  const meId = me?.playerId ?? null;
  const blank = { data: null, stale: false, meId, local };
  if (auth === "signed-out") return { status: "signed-out", ...blank };
  if (auth === "not-member") return { status: "not-member", ...blank };

  const answer = remote ?? cache;
  const mine = answer && (answer.owner === owner || !owner) ? answer : null;
  if (mine?.problem === "signed-out" || mine?.problem === "not-member") return { status: mine.problem, ...blank };
  if (mine?.data) return { status: "ready", data: mine.data, stale: mine.problem === "offline", meId, local };
  return { status: mine?.problem === "offline" ? "offline" : "loading", ...blank };
}

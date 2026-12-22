"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { GAMES } from "@/data/games";
import { puzzleNumber } from "@/lib/games";
import { dailyStreak, gameStreak } from "@/lib/stats";
import { resetInfo, userTimeZone } from "@/lib/time";
import { primeClock } from "@/lib/useNow";
import type { PlayRecord } from "@/lib/types";
import type { QuestView } from "@/components/QuestCard";

type Pending = { gameId: string; day: string; at: number } | undefined;

/**
 * `asOf`: the instant puzzle days / reset times were last resolved. Kept in a tiny external store so
 * it is stamped from a subscription/timer (never during render) and is null on the server.
 */
let asOfValue: number | null = null;
const asOfListeners = new Set<() => void>();
function subscribeAsOf(l: () => void) {
  if (asOfListeners.size === 0) asOfValue = primeClock(); // also freshens the shared ticker so countdowns never flash a placeholder
  asOfListeners.add(l);
  return () => {
    asOfListeners.delete(l);
  };
}
function refreshAsOf() {
  asOfValue = Date.now();
  asOfListeners.forEach((l) => l());
}

/**
 * Builds the quest list for the board.
 *
 * Nothing here ticks every second. The list is recomputed only
 *  - on mount,
 *  - when records / favorites / pending change,
 *  - when the earliest nextReset passes (one setTimeout to that instant).
 * Live countdown text is the job of <Countdown/>, fed by the shared ticker.
 */
export function useQuests(playerId: string | null, records: PlayRecord[], favs: ReadonlySet<string>, pending: Pending) {
  const asOf = useSyncExternalStore(
    subscribeAsOf,
    () => asOfValue,
    () => null,
  );

  // Per-game reset info: depends only on asOf (Intl-heavy, so not recomputed for record/favorite edits).
  const infos = useMemo(() => {
    if (asOf === null) return null;
    const tz = userTimeZone();
    return GAMES.map((g) => resetInfo(g.reset, asOf, tz));
  }, [asOf]);

  const earliest = useMemo(() => (infos ? infos.reduce((m, i) => Math.min(m, i.nextReset), Infinity) : null), [infos]);

  // Re-resolve exactly when the earliest reset passes (and when a hidden tab returns after it).
  useEffect(() => {
    if (earliest === null || !Number.isFinite(earliest)) return;
    let id = 0;
    const refresh = refreshAsOf;
    const arm = () => {
      const wait = Math.min(Math.max(0, earliest - Date.now() + 50), 2 ** 31 - 1);
      id = window.setTimeout(() => (Date.now() >= earliest ? refresh() : arm()), wait);
    };
    const onVis = () => {
      if (document.visibilityState === "visible" && Date.now() >= earliest) refresh();
    };
    arm();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [earliest]);

  const quests = useMemo<QuestView[] | null>(() => {
    if (!infos || !playerId) return null;
    const mine = new Map<string, PlayRecord[]>();
    for (const r of records) {
      if (r.playerId !== playerId) continue;
      const list = mine.get(r.gameId);
      if (list) list.push(r);
      else mine.set(r.gameId, [r]);
    }
    return GAMES.map((game, i) => {
      const info = infos[i];
      const own = mine.get(game.id) ?? [];
      return {
        game,
        day: info.day,
        nextReset: info.nextReset,
        puzzleNo: puzzleNumber(game, info.day),
        record: own.find((r) => r.day === info.day),
        streak: own.length ? gameStreak(own, playerId, game.id, info.day, game.reset.weekday === undefined ? 1 : 7) : 0,
        fav: favs.has(game.id),
        pending: pending?.gameId === game.id && pending.day === info.day,
      };
    });
  }, [infos, playerId, records, favs, pending]);

  const dayStreak = useMemo(() => (asOf !== null && playerId ? dailyStreak(records, playerId, asOf) : 0), [asOf, playerId, records]);

  return { quests, dayStreak };
}

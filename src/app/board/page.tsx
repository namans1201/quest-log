"use client";

import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { GAMES } from "@/data/games";
import { CATEGORIES, CATEGORY_ORDER } from "@/config/categories";
import { actions, useStore } from "@/lib/store";
import { daysBetween, describeReset, previousDay, resetInfo } from "@/lib/time";
import { STARTER_LINEUP, gameById, parseShare, puzzleNumber } from "@/lib/games";
import type { Category, Game, PlayRecord, Player } from "@/lib/types";
import { QuestCard, QuestRow, type QuestView } from "@/components/QuestCard";
import { Sprite } from "@/components/Sprite";
import { AvatarIcon } from "@/components/players/AvatarStage";
import { PixelSelect } from "@/components/ui/PixelSelect";
import { PixelSegmented } from "@/components/ui/PixelSegmented";
import { Countdown } from "@/components/board/Countdown";
import { PasteBox } from "@/components/board/PasteBox";
import { ClearDialog } from "@/components/board/ClearDialog";
import { useQuests } from "@/components/board/useQuests";
import { numberingTrust, pasteDay } from "@/components/board/pasteDay";

type Status = "all" | "todo" | "done";
type Sort = "reset" | "name" | "category";
type Scope = "fav" | "all";
type ViewMode = "cards" | "list";

const SORT_OPTIONS = [
  { value: "reset", label: "Resets soonest" },
  { value: "name", label: "A → Z" },
  { value: "category", label: "Category" },
] as const;
const STATUS_OPTIONS = [["all", "All"], ["todo", "To do"], ["done", "Cleared"]] as const;
const VIEW_OPTIONS = [["cards", "▦ Cards"], ["list", "☰ List"]] as const;
const CHIP_CATEGORIES = CATEGORY_ORDER.filter((c) => GAMES.some((g) => g.category === c));
const collator = new Intl.Collator();
// Globle shares carry a date instead of a puzzle number
const GLOBLE_DATE = /^🌎 ([A-Z][a-z]{2}) (\d{1,2}), (\d{4}) 🌍/m;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function sharedDate(text: string): string | null {
  const m = GLOBLE_DATE.exec(text);
  const month = m ? MONTHS.indexOf(m[1]) + 1 : 0;
  return m && month ? `${m[3]}-${String(month).padStart(2, "0")}-${m[2].padStart(2, "0")}` : null;
}
// lowercase search haystack per game, built once
const HAYSTACK = new Map(GAMES.map((g) => [g.id, `${g.name} ${g.publisher} ${g.description}`.toLowerCase()]));

export default function Board() {
  const router = useRouter();
  const hydrated = useStore((s) => s.hydrated);
  const players = useStore((s) => s.players);
  const currentId = useStore((s) => s.currentPlayerId);
  const records = useStore((s) => s.records);
  const lineups = useStore((s) => s.lineups);
  const pendingMap = useStore((s) => s.pending);
  const mode = useStore((s) => s.mode);
  const auth = useStore((s) => s.auth);
  const me = useStore((s) => s.me);
  const syncError = useStore((s) => s.syncError);
  // The store drops the current player when the session ends; remember it so the cached board stays up.
  const [lastId, setLastId] = useState(currentId);
  if (currentId && currentId !== lastId) setLastId(currentId);
  const playerId = currentId ?? (auth === "signed-out" ? lastId : null);

  const player = players.find((p) => p.id === playerId);
  const adminWithoutPlayer = mode === "sync" && auth === "member" && !!me?.isAdmin && !player;
  const pending = playerId ? pendingMap[playerId] : undefined;
  // Favorites live in the store's per-player `lineups` list (ordered).
  const favList = useMemo(() => (playerId && lineups[playerId]) || STARTER_LINEUP, [lineups, playerId]);
  const favSet = useMemo(() => new Set(favList), [favList]);

  const [view, setView] = useState<ViewMode>("cards");
  const [status, setStatus] = useState<Status>("all");
  const [sort, setSort] = useState<Sort>("reset");
  const [scope, setScope] = useState<Scope>("fav");
  const [cats, setCats] = useState<Set<Category>>(new Set());
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [toast, setToast] = useState<string | null>(null);
  const [askFor, setAskFor] = useState<Game | null>(null);
  const toastTimer = useRef<number>(0);

  const { quests, dayStreak } = useQuests(playerId, records, favSet, pending);

  // Handlers read the latest player/favorites through a ref so their identity never changes
  // (keeps React.memo on cards effective: toggling one card does not re-render the others).
  const latest = useRef({ playerId, favList, records, pendingMap });
  useEffect(() => {
    latest.current = { playerId, favList, records, pendingMap };
  });

  useEffect(() => {
    // wait for the sign-in answer before deciding there is nobody to show
    if (auth === "not-member" || (hydrated && auth !== "unknown" && !player && !adminWithoutPlayer)) router.replace("/");
  }, [hydrated, auth, player, adminWithoutPlayer, router]);

  const say = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // When the tab comes back into focus after PLAY, ask whether the quest was cleared.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState !== "visible" || !pending) return;
      const g = gameById.get(pending.gameId);
      if (!g) return;
      // a PLAY from before this game's last reset is stale: drop it quietly
      if (resetInfo(g.reset, Date.now()).day !== pending.day) {
        if (playerId) actions.setPending(playerId, undefined);
        return;
      }
      if (Date.now() - pending.at > 8_000) setAskFor(g);
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onVis);
    };
  }, [pending, playerId]);

  const favQuests = useMemo(() => (quests ? quests.filter((q) => q.fav) : []), [quests]);
  const cleared = useMemo(() => favQuests.filter((q) => q.record).length, [favQuests]);
  const soonest = useMemo(() => {
    let best: QuestView | undefined;
    for (const q of favQuests) if (!q.record && (!best || q.nextReset < best.nextReset)) best = q;
    return best;
  }, [favQuests]);

  const shown = useMemo(() => {
    if (!quests) return [];
    const ql = deferredQuery.trim().toLowerCase();
    const list = quests.filter((q) => {
      if (scope === "fav" && !q.fav) return false;
      if (cats.size && !cats.has(q.game.category)) return false;
      if (status === "todo" && q.record) return false;
      if (status === "done" && !q.record) return false;
      if (ql && !HAYSTACK.get(q.game.id)!.includes(ql)) return false;
      return true;
    });
    // favorites keep the order you added them in; in "All games" ties keep catalog order (stable sort), so favoriting never reshuffles
    const order = scope === "fav" ? new Map(favList.map((id, i) => [id, i])) : null;
    list.sort((a, b) => {
      if (sort === "name") return collator.compare(a.game.name, b.game.name);
      if (sort === "category")
        return CATEGORY_ORDER.indexOf(a.game.category) - CATEGORY_ORDER.indexOf(b.game.category) || collator.compare(a.game.name, b.game.name);
      // "reset": uncleared first, then soonest reset, then the order you favorited them
      return Number(!!a.record) - Number(!!b.record) || a.nextReset - b.nextReset || (order ? (order.get(a.game.id) ?? 0) - (order.get(b.game.id) ?? 0) : 0);
    });
    return list;
  }, [quests, scope, cats, status, deferredQuery, sort, favList]);

  const markCleared = useCallback(
    (game: Game, extra?: Partial<Pick<PlayRecord, "day" | "at" | "score" | "puzzleNumber" | "shareText">>) => {
      const pid = latest.current.playerId;
      if (!pid) return;
      const now = Date.now();
      actions.markPlayed({ playerId: pid, gameId: game.id, day: resetInfo(game.reset, now).day, at: now, ...extra });
      say(`${game.name} cleared${extra?.score ? ` · ${extra.score}` : ""}!`);
    },
    [say],
  );

  const onPlay = useCallback((game: Game) => {
    const pid = latest.current.playerId;
    if (!pid) return;
    const now = Date.now();
    actions.setPending(pid, { gameId: game.id, day: resetInfo(game.reset, now).day, at: now });
    window.open(game.url, "_blank", "noopener,noreferrer");
  }, []);

  const onToggle = useCallback(
    (q: QuestView) => {
      const pid = latest.current.playerId;
      if (!pid) return;
      if (q.record) {
        actions.unmark(pid, q.game.id, q.day);
        say(`${q.game.name} un-cleared`);
      } else markCleared(q.game);
    },
    [markCleared, say],
  );

  const onFav = useCallback(
    (g: Game) => {
      const { playerId: pid, favList: cur } = latest.current;
      if (!pid) return;
      const has = cur.includes(g.id);
      actions.setLineup(pid, has ? cur.filter((id) => id !== g.id) : [...cur, g.id]);
      say(has ? "Removed from favorites" : "Added to favorites");
    },
    [say],
  );

  /** Logs a pasted result under the day it belongs to (see pasteDay). Null if nothing was logged. */
  const logPaste = useCallback(
    (text: string) => {
      const parsed = parseShare(text);
      if (!parsed) {
        say("Couldn't recognise that result — try marking it by hand");
        return null;
      }
      const { game, score, puzzleNumber: n } = parsed;
      const { playerId: pid, favList: cur, records: all, pendingMap: waiting } = latest.current;
      if (!pid) return null;
      const info = resetInfo(game.reset, Date.now());
      const expected = puzzleNumber(game, info.day);
      const date = n ? null : sharedDate(text);
      const own = all.filter((r) => r.playerId === pid && r.gameId === game.id);
      const verdict = pasteDay({
        diff: n && expected !== null ? n - expected : date ? daysBetween(info.day, date) : null,
        trust: numberingTrust(game.id, game.resetConfidence),
        today: info.day,
        loggedOn: n ? own.find((r) => r.puzzleNumber === n && r.day !== info.day)?.day : undefined,
      });
      const label = n ? `${game.name} #${n}` : `${game.name} of ${date}`;
      if (verdict.kind === "logged") {
        say(`You already logged ${label} on ${verdict.on}`);
        return null;
      }
      if (verdict.kind === "other") {
        say(`That's ${label}, not today's${n ? ` (#${expected})` : ""}`);
        return null;
      }
      const extra = { score, puzzleNumber: n, shareText: text.slice(0, 500) };
      if (verdict.kind === "today") markCleared(game, extra);
      else {
        let day = info.day;
        for (let i = 0; i < verdict.daysAgo; i++) day = previousDay(day);
        // Stamp it inside that day (not "now"), so it doesn't count towards today's day streak.
        const then = info.lastReset - (verdict.daysAgo - 1) * 86_400_000 - 3_600_001;
        const playing = waiting[pid];
        markCleared(game, { ...extra, day, at: Math.max(then, own.find((r) => r.day === day)?.at ?? 0) });
        // markPlayed drops the "in play" marker, but that one is for today's puzzle
        if (playing?.gameId === game.id) actions.setPending(pid, playing);
        say(`That's ${label}: logged under ${day}. Today's is still open`);
      }
      if (!cur.includes(game.id)) actions.setLineup(pid, [...cur, game.id]);
      return { game, today: verdict.kind === "today" };
    },
    [markCleared, say],
  );
  const onPaste = useCallback((text: string) => logPaste(text) !== null, [logPaste]);

  const toggleCat = useCallback((c: Category) => {
    setCats((prev) => {
      const next = new Set(prev);
      if (next.has(c)) next.delete(c);
      else next.add(c);
      return next;
    });
  }, []);

  if (adminWithoutPlayer) return <NoPlayer />;

  if (!player || !quests || auth === "not-member") {
    return (
      <main className="flex flex-1 items-center justify-center bg-foam">
        <p className="font-display text-xs blink">LOADING…</p>
      </main>
    );
  }

  return (
    <main className="flex-1 bg-foam pb-24">
      <BoardHeader
        player={player}
        mode={mode}
        isAdmin={!!me?.isAdmin}
        cleared={cleared}
        total={favQuests.length}
        streak={dayStreak}
        soonest={soonest}
      />

      <div className="mx-auto flex max-w-[1640px] flex-col gap-4 px-4 pt-4 sm:gap-5 sm:px-6 sm:pt-6 lg:px-10">
        {auth === "signed-out" && (
          <div className="pixel-box flex flex-wrap items-center justify-between gap-2 p-3" style={{ ["--bg" as string]: "#FFD166" }} role="status">
            <p className="font-pixel">You&apos;re signed out, so nothing is syncing. This is the last saved board.</p>
            <button className="pixel-btn" onClick={() => actions.signIn("/board")}>
              Sign in
            </button>
          </div>
        )}

        {syncError && (
          <p className="pixel-box p-3 font-pixel" style={{ ["--bg" as string]: "#FFD166" }} role="alert">
            {syncError}
          </p>
        )}

        <PasteBox onPaste={onPaste} />

        {/* ── Controls: every control is 36px tall with the same border + font ── */}
        <section className="flex flex-col gap-3" aria-label="Filters">
          <div className="flex flex-wrap items-center gap-2">
            <PixelSegmented
              ariaLabel="Which games"
              value={scope}
              onChange={setScope}
              options={[["fav", `♥ Favorites (${favQuests.length})`], ["all", `All games (${GAMES.length})`]]}
            />
            <PixelSegmented ariaLabel="Status" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
            <PixelSegmented ariaLabel="Layout" value={view} onChange={setView} options={VIEW_OPTIONS} />
            <div className="flex w-full items-center gap-2 sm:w-auto xl:ml-auto">
              <PixelSelect className="shrink-0" ariaLabel="Sort by" label="Sort:" value={sort} onChange={setSort} options={SORT_OPTIONS as unknown as { value: Sort; label: string }[]} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="search…"
                aria-label="Search games"
                className="px-ctl px-ring min-w-0 flex-1 appearance-none px-3 outline-none sm:w-56 sm:flex-none"
              />
            </div>
          </div>

          {/* chips: scroll sideways (hidden scrollbar, faded edges) on phones, wrap from sm up */}
          <div
            className="fade-x no-scrollbar -mx-3 flex gap-2.5 overflow-x-auto px-3 pt-0.5 pb-1.5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-1"
            role="group"
            aria-label="Categories"
          >
            {CHIP_CATEGORIES.map((c) => {
              const on = cats.has(c);
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => toggleCat(c)}
                  aria-pressed={on}
                  className="px-ctl px-ring shrink-0 cursor-pointer px-3 whitespace-nowrap"
                  style={{
                    background: on ? CATEGORIES[c].color : "#FFFFFF",
                    borderColor: on ? "#0E2A33" : "rgb(14 42 51 / 0.35)",
                    boxShadow: on ? "3px 3px 0 0 #0E2A33" : undefined,
                    transform: on ? "translate(-1px,-1px)" : undefined,
                  }}
                >
                  {CATEGORIES[c].icon} {CATEGORIES[c].label}
                </button>
              );
            })}
            {cats.size > 0 && (
              <button type="button" className="px-ring h-9 shrink-0 cursor-pointer px-2 text-sm underline" onClick={() => setCats(new Set())}>
                clear
              </button>
            )}
          </div>
        </section>

        {/* ── Quests ── */}
        {shown.length === 0 ? (
          <Empty
            scope={scope}
            status={status}
            filtered={cats.size > 0 || query.trim() !== ""}
            noFavorites={favQuests.length === 0}
            onBrowse={() => setScope("all")}
          />
        ) : view === "cards" ? (
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-5 lg:grid-cols-3 lg:gap-x-7 lg:gap-y-6 xl:grid-cols-4 2xl:grid-cols-5">
            {shown.map((q) => (
              <QuestCard key={q.game.id} q={q} onPlay={onPlay} onToggle={onToggle} onFav={onFav} />
            ))}
          </section>
        ) : (
          <section className="pixel-box overflow-x-auto" style={{ ["--bg" as string]: "#FFFFFF" }}>
            <table className="w-full text-left">
              <thead className="bg-aqua-light font-display text-[8px] uppercase">
                <tr>
                  <th className="py-2 pl-3">✓</th>
                  <th className="py-2">Game</th>
                  <th className="hidden py-2 sm:table-cell">Type</th>
                  <th className="hidden py-2 md:table-cell">Puzzle</th>
                  <th className="py-2">New in</th>
                  <th className="hidden py-2 sm:table-cell">Streak</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {shown.map((q) => (
                  <QuestRow key={q.game.id} q={q} onPlay={onPlay} onToggle={onToggle} onFav={onFav} />
                ))}
              </tbody>
            </table>
          </section>
        )}

        <p className="font-pixel text-sm text-lagoon">
          ♥ = a favorite · timers show when each game&apos;s next puzzle drops (hover for the exact reset time) · progress{" "}
          {mode === "sync" ? "syncs to your account" : "is saved on this device"}
        </p>
      </div>

      {askFor && (
        <ClearDialog
          game={askFor}
          onNotYet={() => {
            actions.setPending(player.id, undefined);
            setAskFor(null);
          }}
          onCleared={() => {
            markCleared(askFor);
            setAskFor(null);
          }}
          onPaste={(t) => {
            const logged = logPaste(t);
            // only today's result for this game answers the question
            if (logged?.today && logged.game.id === askFor.id) setAskFor(null);
            return logged !== null;
          }}
        />
      )}

      {/* on <body> so it is not made inert along with the page while the dialog is open */}
      {toast &&
        createPortal(
          <div className="fixed bottom-6 left-1/2 z-50 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2" role="status">
            <div className="pixel-box pop px-4 py-3 font-display text-[10px] leading-relaxed" style={{ ["--bg" as string]: "#FFD166" }}>
              {toast}
            </div>
          </div>,
          document.body,
        )}
    </main>
  );
}

const BoardHeader = memo(function BoardHeader({
  player,
  mode,
  isAdmin,
  cleared,
  total,
  streak,
  soonest,
}: {
  player: Player;
  mode: "local" | "sync";
  isAdmin: boolean;
  cleared: number;
  total: number;
  streak: number;
  soonest?: QuestView;
}) {
  const pct = total ? cleared / total : 0;
  return (
    <header className="sticky top-0 z-20 border-b-4 border-abyss bg-aqua">
      <div className="mx-auto flex max-w-[1640px] flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2 sm:gap-x-6 sm:px-6 sm:py-3 lg:px-10">
        <Link href="/" className="px-ring font-display text-sm text-abyss hover:text-lagoon sm:text-base">
          QUEST<span className="text-white">LOG</span>
        </Link>

        <div className="flex min-w-0 items-center gap-3">
          <span className="bg-white/60 p-1" style={{ boxShadow: "0 0 0 3px #0E2A33" }}>
            <AvatarIcon avatar={player.avatar} accent={player.color} scale={3} />
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="flex items-center gap-2 font-display text-[10px]">
              {player.name}
              <SyncDot />
            </span>
            <nav className="flex flex-wrap items-center gap-x-3 font-pixel text-xs text-lagoon" aria-label="Board menu">
              {mode === "local" && <HeaderLink href="/">switch player</HeaderLink>}
              <HeaderLink href="/leaderboard">leaderboard</HeaderLink>
              {(mode === "local" || isAdmin) && <HeaderLink href="/admin">players</HeaderLink>}
              {mode === "sync" && <SignOut />}
            </nav>
          </div>
        </div>

        <div className="flex min-w-[200px] flex-1 flex-col gap-1">
          <div className="flex justify-between font-display text-[8px] uppercase">
            <span>Favorites cleared</span>
            <span>
              {cleared}/{total}
            </span>
          </div>
          <div
            className="h-5 bg-foam"
            style={{ boxShadow: "0 0 0 3px #0E2A33" }}
            role="progressbar"
            aria-label="Favorite quests cleared today"
            aria-valuemin={0}
            aria-valuenow={cleared}
            aria-valuemax={total}
          >
            <div className="dither h-full bg-kelp transition-[width] duration-300" style={{ width: `${pct * 100}%` }} />
          </div>
        </div>

        <div className="flex items-center gap-2" title="Days in a row with at least one quest cleared">
          <Sprite name="flame" scale={3} />
          <span className="font-digits text-3xl leading-none">{streak}</span>
        </div>

        {soonest && (
          <div className="hidden flex-col lg:flex" title={`Resets: ${describeReset(soonest.game.reset, soonest.nextReset - 1)}`}>
            <span className="max-w-60 truncate font-pixel text-xs">next to expire: {soonest.game.name}</span>
            <span className="font-digits text-2xl leading-none">
              <Countdown target={soonest.nextReset} variant="plain" />
            </span>
          </div>
        )}
      </div>
    </header>
  );
});

function HeaderLink({ href, children }: { href: "/" | "/leaderboard" | "/admin"; children: string }) {
  return (
    <Link href={href} className="px-ring py-0.5 whitespace-nowrap underline-offset-2 hover:underline">
      {children}
    </Link>
  );
}

/** Only offered while there is a session to end. */
function SignOut() {
  const auth = useStore((s) => s.auth);
  if (auth !== "member") return null;
  return (
    <button type="button" className="px-ring cursor-pointer py-0.5 whitespace-nowrap underline-offset-2 hover:underline" onClick={() => void actions.signOut()}>
      sign out
    </button>
  );
}

/** Sync mode: the admin is signed in but has no player of their own yet. */
function NoPlayer() {
  return (
    <main className="flex flex-1 items-center justify-center bg-foam p-6">
      <div className="pixel-box flex max-w-md flex-col items-center gap-4 p-8 text-center" style={{ ["--bg" as string]: "#FFFFFF" }}>
        <Sprite name="fish" scale={5} />
        <p className="font-display text-xs leading-relaxed">No player is linked to your account yet.</p>
        <p className="font-pixel">Create one on the players page and link your email to it.</p>
        <Link href="/admin" className="pixel-btn">
          Go to players
        </Link>
        <nav className="flex gap-4 font-pixel text-sm text-lagoon">
          <HeaderLink href="/leaderboard">leaderboard</HeaderLink>
          <SignOut />
        </nav>
      </div>
    </main>
  );
}

function Empty({
  scope,
  status,
  filtered,
  noFavorites,
  onBrowse,
}: {
  scope: Scope;
  status: Status;
  filtered: boolean;
  noFavorites: boolean;
  onBrowse: () => void;
}) {
  let text = "No games match.";
  if (scope === "fav" && noFavorites) text = "No favorites yet — browse All games and tap ♥ to add some.";
  else if (status === "todo" && !filtered) text = "All quests cleared! Come back after the reset.";
  return (
    <div className="pixel-box flex flex-col items-center gap-4 p-8 text-center sm:p-10" style={{ ["--bg" as string]: "#FFFFFF" }}>
      <Sprite name={status === "todo" && !filtered ? "star" : "fish"} scale={5} />
      <p className="font-display text-xs leading-relaxed">{text}</p>
      {scope === "fav" && (
        <button className="pixel-btn" onClick={onBrowse}>
          Browse all games
        </button>
      )}
    </div>
  );
}

/** Tiny sync indicator: hidden in local mode, coloured dot in sync mode. */
function SyncDot() {
  const mode = useStore((s) => s.mode);
  const status = useStore((s) => s.syncStatus);
  const pendingOps = useStore((s) => s.pendingOps);
  const auth = useStore((s) => s.auth);
  if (mode !== "sync" || auth !== "member") return null;
  const color = status === "error" ? "#EF476F" : status === "offline" || pendingOps > 0 ? "#FFD166" : status === "syncing" ? "#85CED1" : "#5BC27A";
  const label = status === "error" ? "sync error" : status === "offline" ? "offline — will retry" : pendingOps > 0 ? `${pendingOps} change(s) waiting to sync` : status === "syncing" ? "syncing…" : "synced";
  return (
    <span title={label} aria-label={label} role="status" className="inline-block h-2.5 w-2.5" style={{ background: color, boxShadow: "0 0 0 2px #0E2A33" }} />
  );
}

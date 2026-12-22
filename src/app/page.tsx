"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PixelOcean } from "@/components/PixelOcean";
import { Sprite } from "@/components/Sprite";
import { AvatarStage } from "@/components/players/AvatarStage";
import { AVATARS } from "@/config/avatars";
import { tickOn } from "@/components/admin/palette";
import { QuestTicker } from "@/components/welcome/QuestTicker";
import { Typewriter } from "@/components/welcome/Typewriter";
import { gameById, gameDay } from "@/lib/games";
import { actions, useStore } from "@/lib/store";
import { useTick } from "@/lib/useNow";
import type { Player } from "@/lib/types";
import styles from "./welcome.module.css";

const TITLE = "QUESTLOG";
const TAGLINES = [
  "Every daily puzzle, one board.",
  "Clear your quests before the world resets.",
  "Keep the streak alive. Beat the tide.",
];
const LEAVE_MS = 440;
/** If navigation has not happened this long after choosing, give the screen back instead of freezing it. */
const LEAVE_SAFETY_MS = 2500;
/** "Press any key" must leave browser shortcuts (F5, F12...), Tab and modifiers alone. */
const IGNORED_KEYS = /^(F\d{1,2}|Tab|Shift|Meta|Control|Alt|AltGraph|CapsLock|NumLock|ScrollLock|ContextMenu|PrintScreen|(Media|Audio|Browser|Launch).*)$/;

const subscribeNoop = () => () => {};
const readSearch = () => window.location.search;

/** Only same-site paths are followed after signing in. */
function safeNext(v: string | null): string {
  if (!v || !v.startsWith("/") || v.startsWith("//") || /[\\\u0000-\u001f]/.test(v)) return "/";
  return v;
}

export default function Welcome() {
  const router = useRouter();
  const allPlayers = useStore((s) => s.players);
  const currentId = useStore((s) => s.currentPlayerId);
  const records = useStore((s) => s.records);
  const hydrated = useStore((s) => s.hydrated);
  const sync = useStore((s) => s.mode === "sync");
  const auth = useStore((s) => s.auth);
  const me = useStore((s) => s.me);
  const syncStatus = useStore((s) => s.syncStatus);
  const syncError = useStore((s) => s.syncError);
  const search = useSyncExternalStore(subscribeNoop, readSearch, () => "");
  // minute resolution: "cleared today" rolls over when each game's puzzle day does
  const now = useTick((n) => (n === null ? null : Math.floor(n / 60_000) * 60_000));
  /** The board can be entered: local mode, or a signed-in member. */
  const ready = hydrated && (auth === "local" || auth === "member");
  // In sync mode you only ever see yourself here.
  const players = useMemo(() => (sync ? allPlayers.filter((p) => p.id === me?.playerId) : allPlayers), [sync, allPlayers, me]);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<"title" | "select">("title");
  const [cursor, setCursor] = useState(0);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [night, setNight] = useState(false);
  const [leaving, setLeaving] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const leaveTimer = useRef(0);
  const safetyTimer = useRef(0);
  const leavingRef = useRef(false);

  const onTheme = useCallback((_: unknown, isNight: boolean) => setNight(isNight), []);

  const cleared = useMemo(() => {
    const m: Record<string, number> = {};
    if (now === null) return m;
    for (const r of records) {
      const g = gameById.get(r.gameId);
      if (g && gameDay(g, now).day === r.day) m[r.playerId] = (m[r.playerId] ?? 0) + 1;
    }
    return m;
  }, [records, now]);

  /*
   * `cacheComponents` keeps "/" mounted inside <Activity mode="hidden"> after we navigate away, so this
   * component's state survives. Effects are torn down when the route is hidden and recreated when it is
   * shown again, so the cleanup below is where "leaving" gets undone (also on a bfcache restore).
   */
  useEffect(() => {
    const reset = () => {
      window.clearTimeout(leaveTimer.current);
      window.clearTimeout(safetyTimer.current);
      leavingRef.current = false;
      setLeaving(null);
    };
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) reset();
    };
    router.prefetch("/board");
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      reset();
      setAdding(false);
      setName("");
      setBusy(false);
    };
  }, [router]);

  const total = players.length + (sync ? 0 : 1); // + "new player" slot (local mode only)
  const screen = ready ? stage : "title";

  const start = useCallback(
    (p: Player) => {
      if (leavingRef.current) return;
      actions.choosePlayer(p.id);
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        router.push("/board");
        return;
      }
      // quick in-card celebration + "READY!" stamp, then go
      leavingRef.current = true;
      setLeaving(p.id);
      leaveTimer.current = window.setTimeout(() => router.push("/board"), LEAVE_MS);
      // safety net: never leave the screen frozen if the navigation does not happen
      safetyTimer.current = window.setTimeout(() => {
        leavingRef.current = false;
        setLeaving(null);
      }, LEAVE_SAFETY_MS);
    },
    [router],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!ready || adding || leaving) return;
      // Enter/Space on a focused button or link keeps its own meaning
      const el = document.activeElement;
      const own = (e.key === "Enter" || e.key === " ") && (el instanceof HTMLButtonElement || el instanceof HTMLAnchorElement);
      if (screen === "title") {
        if (own || e.metaKey || e.ctrlKey || e.altKey || IGNORED_KEYS.test(e.key)) return;
        // stop the same keypress from also "clicking" the player card that receives focus next
        e.preventDefault();
        setStage("select");
        return;
      }
      if (e.key === "Escape") setStage("title");
      else if (own || total === 0) return;
      else {
        const cols = window.innerWidth >= 768 ? Math.min(total, 5) : 2;
        if (e.key === "ArrowRight") setCursor((c) => (c + 1) % total);
        else if (e.key === "ArrowLeft") setCursor((c) => (c - 1 + total) % total);
        else if (e.key === "ArrowDown") setCursor((c) => Math.min(total - 1, c + cols));
        else if (e.key === "ArrowUp") setCursor((c) => Math.max(0, c - cols));
        else if (e.key === "Enter" || e.key === " ") {
          const i = Math.min(cursor, total - 1);
          if (i < players.length) start(players[i]);
          else setAdding(true);
        } else return;
      }
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, screen, cursor, total, players, start, adding, leaving]);

  useEffect(() => {
    if (screen === "select" && !adding) {
      const slots = gridRef.current?.querySelectorAll<HTMLElement>("[data-slot]");
      slots?.[Math.min(cursor, slots.length - 1)]?.focus({ preventScroll: true });
    }
  }, [screen, cursor, adding, total]);

  const createPlayer = () => {
    const trimmed = name.trim().slice(0, 14);
    if (!trimmed) return;
    const n = players.length;
    const p: Player = {
      id: `u-${Date.now().toString(36)}`,
      name: trimmed,
      avatar: AVATARS[n % AVATARS.length].id,
      color: AVATARS[n % AVATARS.length].defaultColor,
    };
    actions.addPlayer(p);
    router.push("/board");
  };

  const signOut = async (thenSignIn = false) => {
    setBusy(true);
    await actions.signOut();
    setBusy(false);
    setStage("title");
    if (thenSignIn) actions.signIn("/");
  };
  const retry = async () => {
    setBusy(true);
    await actions.syncNow();
    setBusy(false);
  };

  const params = new URLSearchParams(search);
  const next = safeNext(params.get("next"));
  const failed = params.get("signin") === "failed";
  const current = players.find((p) => p.id === currentId);
  const ink = night ? "text-foam" : "text-abyss";
  const sub = night ? "text-aqua-light" : "text-lagoon";
  const shadow = night ? "#0E2A33" : "#85CED1";
  const light = { ["--bg" as string]: night ? "#B9E4E5" : "#FFF4DE" };
  const manage = (
    <Link href="/admin" className="pixel-btn inline-flex items-center gap-2" style={light}>
      <Sprite name="gear" scale={2} /> Manage players
    </Link>
  );
  const isMember = sync && auth === "member";
  const board = isMember && (
    <Link href="/leaderboard" className="pixel-btn pointer-events-auto inline-flex items-center gap-2" style={light}>
      <Sprite name="star" scale={2} /> Leaderboard
    </Link>
  );
  const who = isMember && (
    <div className="pointer-events-auto flex flex-col items-center gap-2">
      <p className="flex flex-wrap items-center justify-center gap-x-2 border-2 border-abyss bg-sand px-2 py-1 font-pixel text-sm text-abyss">
        <span className="break-all">Signed in as {me?.email}</span>
        <button type="button" className="pixel-focus cursor-pointer underline" disabled={busy} onClick={() => void signOut()}>
          Sign out
        </button>
      </p>
      {syncError?.startsWith("Couldn't sign out") && (
        <p role="alert" className="pixel-box px-3 py-2 font-pixel text-base">
          {syncError}
        </p>
      )}
    </div>
  );

  return (
    <main className={`relative flex-1 min-h-dvh overflow-hidden ${night ? `bg-abyss ${styles.night}` : "bg-foam"}`}>
      <PixelOcean className="absolute inset-0 h-full w-full" onTheme={onTheme} />
      {leaving && <div className={`${styles.flash} pointer-events-none fixed inset-0 z-20 bg-white`} />}

      <div
        className={`pointer-events-none relative z-10 flex min-h-dvh flex-col items-center px-4 ${
          screen === "title" ? "justify-start pt-[60px] sm:pt-[clamp(28px,5.5vh,64px)]" : "justify-center pt-16 pb-10 sm:py-10"
        }`}
      >
        {screen === "title" ? (
          /* Title block sits in the top ~45% so the yacht's lane (PixelOcean wave row 1, ~62% down) stays clear. */
          <div className="flex w-full flex-col items-center gap-[clamp(10px,2vh,24px)] text-center">
            <div className="flex items-end gap-3 bob">
              <Sprite name="coin" scale={4} />
              <Sprite name="star" scale={4} />
              <Sprite name="gem" scale={4} />
            </div>
            <h1 aria-label="QuestLog" className="font-display whitespace-nowrap leading-tight" style={{ fontSize: "clamp(30px, min(10.5vw, 8.6vh), 72px)" }}>
              {[...TITLE].map((ch, i) => (
                <span
                  key={i}
                  aria-hidden
                  className={`${styles.letter} pointer-events-auto ${i < 5 ? ink : night ? "text-aqua" : "text-aqua-deep"}`}
                  style={{ ["--d" as string]: `${i * 70}ms`, textShadow: `4px 4px 0 ${shadow}` }}
                >
                  <span className={styles.letterInner}>{ch}</span>
                </span>
              ))}
            </h1>
            <Typewriter lines={TAGLINES} className={`min-h-[3.4rem] max-w-md font-pixel text-lg sm:min-h-[2.4rem] sm:text-xl ${sub}`} />
            {ready ? (
              <>
                <div className="pointer-events-auto flex flex-col items-center gap-2 sm:flex-row sm:gap-4">
                  <button className="pixel-btn text-sm sm:text-base" onClick={() => setStage("select")}>
                    <span className="blink">▶</span> Press start
                  </button>
                  {current && (
                    <button
                      className="pixel-btn"
                      style={{ ["--bg" as string]: current.color, ["--fg" as string]: tickOn(current.color) }}
                      onClick={() => start(current)}
                    >
                      Continue as {current.name}
                    </button>
                  )}
                </div>
                {board}
              </>
            ) : hydrated && auth === "signed-out" ? (
              <div className="pointer-events-auto flex flex-col items-center gap-3">
                {failed && (
                  <p role="alert" className="pixel-box max-w-xs px-3 py-2 font-pixel text-base">
                    Sign-in didn&apos;t finish. Please try again.
                  </p>
                )}
                <button className="pixel-btn text-sm sm:text-base" onClick={() => actions.signIn(next)}>
                  <span className="blink">▶</span> Sign in with Google
                </button>
              </div>
            ) : hydrated && auth === "not-member" ? (
              <div className="pixel-box pointer-events-auto flex max-w-sm flex-col items-center gap-4 p-5">
                <p role="status" className="font-pixel text-lg break-words [overflow-wrap:anywhere]">
                  You&apos;re signed in as <strong>{me?.email ?? "this account"}</strong>. Ask the admin to add you.
                </p>
                <div className="flex flex-wrap justify-center gap-3">
                  <button className="pixel-btn" disabled={busy} onClick={() => void signOut(true)}>
                    Switch account
                  </button>
                  <button className="pixel-btn" style={{ ["--bg" as string]: "#EEF9F8" }} disabled={busy} onClick={() => void retry()}>
                    Try again
                  </button>
                </div>
                {syncError && (
                  <p role="alert" className="font-pixel text-base text-berry">
                    {syncError}
                  </p>
                )}
              </div>
            ) : hydrated || syncStatus === "offline" || syncStatus === "error" ? (
              <div className="pixel-box pointer-events-auto flex flex-col items-center gap-3 p-4">
                <p role="alert" className="font-pixel text-lg">
                  Can&apos;t reach the server.
                </p>
                <button className="pixel-btn" disabled={busy} onClick={() => void retry()}>
                  Try again
                </button>
              </div>
            ) : (
              <p role="status" className={`font-display text-xs ${ink}`}>
                Loading...
              </p>
            )}
          </div>
        ) : (
          <div className="pointer-events-auto flex w-full max-w-4xl flex-col items-center gap-6 pop sm:gap-8">
            <h2 className={`pointer-events-none font-display whitespace-nowrap text-base sm:text-3xl ${ink}`} style={{ textShadow: `3px 3px 0 ${night ? "#0E2A33" : "#FFFFFF"}` }}>
              {sync ? "Your player" : "Choose your player"}
            </h2>
            {sync && players.length === 0 && (
              <p className="pixel-box max-w-sm p-4 text-center font-pixel text-lg">
                You don&apos;t have a player yet. Add one in Manage players and link your Google email to it.
              </p>
            )}
            <div ref={gridRef} className={sync ? "grid w-full max-w-[13rem] grid-cols-1" : "grid w-full grid-cols-2 gap-4 sm:gap-5 md:grid-cols-5"}>
              {players.map((p, i) => {
                const active = cursor === i;
                const fg = active ? tickOn(p.color) : "#0E2A33";
                const going = leaving === p.id;
                const n = cleared[p.id] ?? 0;
                return (
                  <button
                    key={p.id}
                    data-slot
                    onClick={() => start(p)}
                    onMouseEnter={() => !leaving && setCursor(i)}
                    onFocus={() => !leaving && setCursor(i)}
                    className="pixel-box pixel-focus pop flex flex-col items-center gap-3 px-3 py-5"
                    style={{
                      ["--bg" as string]: active ? p.color : "#FFF4DE",
                      color: fg,
                      translate: active ? "0 -6px" : undefined,
                      animationDelay: `${i * 60}ms`,
                    }}
                  >
                    {going && (
                      <span className={`${styles.ready} pointer-events-none absolute left-1/2 top-[110px] z-40 -translate-x-1/2 whitespace-nowrap border-4 border-abyss bg-coral px-2 py-1 font-display text-[10px] text-abyss`}>
                        READY!
                      </span>
                    )}
                    <span className={`block w-full ${going ? styles.celebrate : ""}`}>
                      <AvatarStage avatar={p.avatar} accent={p.color} active={active && !going} phase={i * 700} />
                    </span>
                    <span className="font-display text-[10px]">{p.name}</span>
                    <span className="flex min-h-4 items-center gap-1 font-pixel text-xs">
                      {now !== null ? (
                        <>
                          <Sprite name={n > 0 ? "check" : "clock"} scale={2} />
                          {n > 0 ? `${n} cleared today` : "no quests yet"}
                        </>
                      ) : null}
                    </span>
                    <span className={`min-h-4 font-pixel text-xs ${active && !going ? "blink" : "invisible"}`} aria-hidden>
                      ▲ select
                    </span>
                  </button>
                );
              })}
              {!sync && (
              <button
                data-slot
                onClick={() => setAdding(true)}
                onFocus={() => !leaving && setCursor(players.length)}
                onMouseEnter={() => !leaving && setCursor(players.length)}
                className={`pixel-box pixel-focus pop flex flex-col items-center justify-center gap-3 px-3 py-5 md:col-span-1 ${players.length % 2 === 0 ? "col-span-2" : ""}`}
                style={{
                  ["--bg" as string]: cursor === players.length ? "#B9E4E5" : "#EEF9F8",
                  translate: cursor === players.length ? "0 -6px" : undefined,
                  animationDelay: `${players.length * 60}ms`,
                }}
              >
                <span className="font-display text-3xl leading-none text-lagoon">+</span>
                <span className="font-display text-[10px] text-abyss">New player</span>
              </button>
              )}
            </div>

            {adding && (
              <form
                className="pixel-box pop flex w-full max-w-sm flex-col gap-3 p-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  createPlayer();
                }}
              >
                <label className="font-display text-[10px]" htmlFor="pname">
                  Enter name
                </label>
                <input
                  id="pname"
                  autoFocus
                  maxLength={14}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== "Escape") return;
                    e.stopPropagation(); // do not also send the whole screen back to the title
                    setAdding(false);
                  }}
                  autoComplete="off"
                  spellCheck={false}
                  className={`${styles.field} border-4 border-abyss bg-foam px-3 py-2 font-display text-sm uppercase text-abyss placeholder:text-abyss/40 focus:bg-white`}
                  placeholder="AAA"
                />
                <div className="flex justify-end gap-2">
                  <button type="button" className="pixel-btn" style={{ ["--bg" as string]: "#EEF9F8" }} onClick={() => setAdding(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="pixel-btn" disabled={!name.trim()}>
                    OK
                  </button>
                </div>
              </form>
            )}

            <div className="flex flex-col items-center gap-3">
              {(!sync || me?.isAdmin) && manage}
              {board}
              {who}
              <p className={`hidden font-pixel text-sm md:block ${sub}`}>{sync ? "enter to play · esc to go back" : "← → to move · enter to choose · esc to go back"}</p>
            </div>
          </div>
        )}
      </div>
      {screen === "title" && (
        <div className="pointer-events-auto absolute inset-x-0 bottom-3 z-10 flex flex-col items-center gap-3 px-3 sm:bottom-4">
          {who}
          <QuestTicker night={night} />
        </div>
      )}
    </main>
  );
}

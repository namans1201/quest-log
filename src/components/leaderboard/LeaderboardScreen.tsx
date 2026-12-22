"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PixelSegmented } from "@/components/ui/PixelSegmented";
import { PixelSelect } from "@/components/ui/PixelSelect";
import { GAMES } from "@/data/games";
import {
  POINTS,
  formatValue,
  rankByPoints,
  rankByStreak,
  rankGame,
  yesterdayChampions,
  type Leaderboard,
  type Period,
} from "@/lib/leaderboard";
import { actions } from "@/lib/store";
import { Podium } from "./Podium";
import { RankTable } from "./parts";
import { useLeaderboard } from "./useLeaderboard";

const PERIODS = [["today", "Today"], ["week", "This week"], ["all", "All time"]] as const;
const PERIOD_WORDS: Record<Period, string> = { today: "today", week: "this week", all: "all time" };

const Box = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="pixel-box flex flex-col gap-3 p-3 sm:p-4" aria-label={title}>
    <h2 className="font-display text-[11px]">{title}</h2>
    {children}
  </section>
);

function Message({ children, action }: { children: React.ReactNode; action?: { label: string; run: () => void } }) {
  return (
    <div className="pixel-box flex flex-col items-center gap-3 p-6 text-center" role="status">
      <p className="font-pixel">{children}</p>
      {action && (
        <button type="button" className="pixel-btn" onClick={action.run}>
          {action.label}
        </button>
      )}
    </div>
  );
}

export function LeaderboardScreen() {
  const { status, data, stale, meId, local } = useLeaderboard();
  const [period, setPeriod] = useState<Period>("today");

  return (
    <main className="flex-1 bg-foam pb-16">
      <header className="border-b-[3px] border-abyss bg-aqua">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <h1 className="font-display text-sm sm:text-lg">LEADERBOARD</h1>
          <nav className="flex gap-2" aria-label="Pages">
            <Link href="/board" className="pixel-btn">
              ← Board
            </Link>
            <Link href="/" className="pixel-btn" style={{ ["--bg" as string]: "#FFF4DE" }}>
              Title
            </Link>
          </nav>
        </div>
      </header>

      <div className="mx-auto flex max-w-3xl flex-col gap-5 px-4 pt-5">
        {status === "loading" && <Message>Loading the scores…</Message>}
        {status === "offline" && <Message>You seem to be offline. The leaderboard will load when you&apos;re back.</Message>}
        {status === "signed-out" && (
          <Message action={{ label: "Sign in", run: () => actions.signIn("/leaderboard") }}>Sign in to see the leaderboard.</Message>
        )}
        {status === "not-member" && (
          <Message action={{ label: "Sign out", run: () => void actions.signOut() }}>
            This account isn&apos;t on the player list. Ask the admin to add your email.
          </Message>
        )}
        {status === "ready" && data && (
          <>
            {stale && (
              <p className="pixel-box p-2 text-center font-pixel text-sm" style={{ ["--bg" as string]: "#FFD166" }} role="status">
                Offline: showing the last scores loaded.
              </p>
            )}
            <PixelSegmented ariaLabel="Period" value={period} onChange={setPeriod} options={PERIODS} className="self-center" />
            <Boards data={data} period={period} meId={meId} local={local} />
          </>
        )}
      </div>
    </main>
  );
}

function Boards({ data, period, meId, local }: { data: Leaderboard; period: Period; meId: string | null; local: boolean }) {
  const champions = useMemo(() => yesterdayChampions(data.players), [data]);
  const points = useMemo(() => rankByPoints(data.players, period), [data, period]);
  const streaks = useMemo(() => rankByStreak(data.players), [data]);
  const top = points.filter((r) => r.item[period].points > 0).slice(0, 3);

  return (
    <>
      <Box title="Quest points">
        {top.length ? (
          <Podium top={top} period={period} meId={meId} champions={champions} />
        ) : (
          <p className="text-center font-pixel">No clears yet, be the first</p>
        )}
        <RankTable
          caption={`Quest points, ${PERIOD_WORDS[period]}`}
          meId={meId}
          champions={champions}
          rows={points.map(({ rank, item }) => ({ rank, player: item, row: item[period] }))}
          columns={[
            { head: "Points", cell: (t) => t.points },
            { head: "Cleared", cell: (t) => t.clears },
          ]}
        />
      </Box>

      <Box title="Streaks">
        <RankTable
          caption="Day streaks"
          meId={meId}
          champions={champions}
          rows={streaks.map(({ rank, item }) => ({ rank, player: item, row: item }))}
          columns={[
            { head: "Current", cell: (p) => p.streak },
            { head: "Best", cell: (p) => p.bestStreak },
          ]}
        />
      </Box>

      <GameBoard data={data} period={period} meId={meId} champions={champions} />

      <aside className="px-1 font-pixel text-sm">
        <p>
          <strong>How points work:</strong> {POINTS.clear} per game cleared, +{POINTS.bigDay} on a day with {POINTS.bigDayClears} or
          more, +{POINTS.streakDay} for each day that continues a streak.
        </p>
        {local && <p className="mt-1">These scores come from this device only.</p>}
      </aside>
    </>
  );
}

function GameBoard({ data, period, meId, champions }: { data: Leaderboard; period: Period; meId: string | null; champions: Set<string> }) {
  const games = useMemo(() => {
    const played = new Set(data.games.map((g) => g.gameId));
    return GAMES.filter((g) => g.better && played.has(g.id)).sort((a, b) => a.name.localeCompare(b.name));
  }, [data]);
  const [picked, setPicked] = useState("");
  // a game with results in this period comes first
  const game = games.find((g) => g.id === picked) ?? games.find((g) => rankGame(data, g.id, period, g.better!).length) ?? games[0];
  const rows = game ? rankGame(data, game.id, period, game.better!) : [];
  const unit = game?.unit ?? "score";
  const head = period === "today" ? unit : `Avg ${unit}`;

  return (
    <Box title="Game by game">
      <p className="font-pixel text-sm">Only pasted results count here.</p>
      {!game ? (
        <p className="text-center font-pixel">No pasted results yet.</p>
      ) : (
        <>
          <PixelSelect
            ariaLabel="Game"
            label="Game:"
            value={game.id}
            onChange={setPicked}
            options={games.map((g) => ({ value: g.id, label: g.name }))}
            className="self-start"
          />
          <p className="font-pixel text-sm text-lagoon">{game.better === "low" ? "Lowest first" : "Highest first"}</p>
          {rows.length ? (
            <RankTable
              caption={`${game.name}, ${PERIOD_WORDS[period]}`}
              meId={meId}
              champions={champions}
              rows={rows.map(({ rank, item }) => ({ rank, player: item.player, row: item }))}
              columns={[
                {
                  head: head.charAt(0).toUpperCase() + head.slice(1),
                  cell: (r) => r.score ?? formatValue(r.value, data.games.find((g) => g.gameId === game.id)!.kind),
                },
                { head: "Plays", cell: (r) => r.plays },
              ]}
            />
          ) : (
            <p className="text-center font-pixel">No results for this game {PERIOD_WORDS[period]}.</p>
          )}
        </>
      )}
    </Box>
  );
}

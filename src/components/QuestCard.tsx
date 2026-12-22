"use client";

import { memo } from "react";
import type { Game, PlayRecord } from "@/lib/types";
import { CATEGORIES } from "@/config/categories";
import { Sprite } from "./Sprite";
import { Countdown } from "./board/Countdown";
import { FavButton } from "./board/FavButton";

export type QuestView = {
  game: Game;
  day: string;
  /** Instant of this game's next reset (ms). The Countdown leaf derives the remaining time from it. */
  nextReset: number;
  puzzleNo: number | null;
  record?: PlayRecord;
  streak: number;
  fav: boolean;
  pending: boolean;
};

type Handlers = {
  onPlay: (g: Game) => void;
  onToggle: (q: QuestView) => void;
  onFav: (g: Game) => void;
};

type Props = { q: QuestView } & Handlers;

/** Re-render a card/row only when something it displays (or a handler) actually changed. */
function same(a: Props, b: Props) {
  const x = a.q;
  const y = b.q;
  return (
    a.onPlay === b.onPlay &&
    a.onToggle === b.onToggle &&
    a.onFav === b.onFav &&
    x.game === y.game &&
    x.day === y.day &&
    x.nextReset === y.nextReset &&
    x.puzzleNo === y.puzzleNo &&
    x.record === y.record &&
    x.streak === y.streak &&
    x.fav === y.fav &&
    x.pending === y.pending
  );
}

export const QuestCard = memo(function QuestCard({ q, onPlay, onToggle, onFav }: Props) {
  const cat = CATEGORIES[q.game.category];
  const done = !!q.record;
  const toggleFav = () => onFav(q.game);
  return (
    <article className="pixel-box flex min-w-0 flex-col overflow-hidden" style={{ ["--bg" as string]: done ? "#E4F5E9" : "#FFF4DE" }}>
      <div className="dither flex h-10 items-center justify-between gap-2 pr-1 pl-3" style={{ background: cat.color }}>
        <span className="min-w-0 truncate font-display text-[8px] uppercase tracking-wider text-abyss">{cat.label}</span>
        <div className="flex shrink-0 items-center gap-1">
          {!done && q.pending && <span className="font-display text-[8px] text-coral blink">IN PLAY…</span>}
          {q.streak > 0 && (
            <span className="flex items-center gap-1 font-digits text-xl leading-none text-abyss" title={`${q.streak}-${q.game.reset.weekday === undefined ? "day" : "week"} streak`}>
              <Sprite name="flame" scale={2} /> {q.streak}
            </span>
          )}
          <FavButton on={q.fav} name={q.game.name} onToggle={toggleFav} />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 px-3 pt-3 pb-3 sm:px-4 sm:pb-4">
        <div className="flex items-start gap-3">
          <span className="text-3xl leading-none" aria-hidden>
            {q.game.icon}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="line-clamp-2 font-display text-[12px] leading-snug [overflow-wrap:anywhere] text-abyss" title={q.game.name}>
              {q.game.name}
            </h3>
            <p className="truncate font-pixel text-sm text-lagoon">
              {q.game.publisher}
              {q.puzzleNo !== null && <> · #{q.puzzleNo.toLocaleString()}</>}
            </p>
          </div>
        </div>
        <p className="line-clamp-2 font-pixel text-[15px] leading-snug text-abyss/80">{q.game.description}</p>
        {(q.game.links?.length || (q.game.paywall && q.game.paywall !== "none")) && (
          <div className="flex flex-wrap items-center gap-2 font-pixel text-xs">
            {q.game.paywall === "subscription" && <span className="bg-sun px-1.5">$ subscription</span>}
            {q.game.paywall === "partial" && <span className="bg-sun/60 px-1.5">partly free</span>}
            {q.game.paywall === "account" && <span className="bg-aqua-light px-1.5">login</span>}
            {q.game.links?.map((l) => (
              <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="px-ring underline decoration-2 underline-offset-2 hover:text-coral">
                {l.label} ↗
              </a>
            ))}
          </div>
        )}

        {done && (
          // in normal flow (never overlaps the name or buttons); transform-only stamp animation
          <div className="mt-1 self-start">
            <div className="stamp max-w-full border-4 border-kelp bg-white/80 px-2 py-1 font-display text-[10px] break-words text-kelp">
              CLEARED{q.record?.score ? ` ${q.record.score}` : ""}
            </div>
          </div>
        )}

        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <Countdown target={q.nextReset} variant="card" rule={q.game.reset} />
          <div className="flex shrink-0 items-center">
            <button
              className="pixel-btn inline-flex h-10 min-w-10 items-center justify-center !px-2 !py-0"
              style={{ ["--bg" as string]: done ? "#5BC27A" : "#EEF9F8" }}
              aria-pressed={done}
              aria-label={done ? `Undo cleared: ${q.game.name}` : `Mark ${q.game.name} cleared`}
              onClick={() => onToggle(q)}
              title={done ? "Cleared — click to undo" : "Mark as cleared"}
            >
              {done ? "✓" : "□"}
            </button>
            <button
              className="pixel-btn inline-flex h-10 min-w-[4.5rem] items-center justify-center !px-3 !py-0"
              aria-label={`Play ${q.game.name}`}
              onClick={() => onPlay(q.game)}
            >
              Play
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}, same);

export const QuestRow = memo(function QuestRow({ q, onPlay, onToggle, onFav }: Props) {
  const cat = CATEGORIES[q.game.category];
  const done = !!q.record;
  return (
    <tr className="border-b-2 border-abyss/15" style={{ background: done ? "#E4F5E9" : undefined }}>
      <td className="py-2 pr-2 pl-3">
        <button
          className="px-ring flex h-8 w-8 items-center justify-center border-[3px] border-abyss font-display text-[10px]"
          style={{ background: done ? "#5BC27A" : "#FFFFFF" }}
          onClick={() => onToggle(q)}
          aria-pressed={done}
          aria-label={done ? `Undo ${q.game.name}` : `Mark ${q.game.name} cleared`}
        >
          {done ? "✓" : ""}
        </button>
      </td>
      <td className="max-w-[16rem] py-2 pr-3">
        <div className="flex items-center gap-2">
          <span className="text-xl" aria-hidden>
            {q.game.icon}
          </span>
          <span className="line-clamp-2 min-w-0 font-display text-[10px] leading-snug [overflow-wrap:anywhere]">{q.game.name}</span>
          {q.record?.score && <span className="shrink-0 font-digits text-lg text-kelp">{q.record.score}</span>}
          {!done && q.pending && <span className="shrink-0 font-display text-[8px] text-coral blink">IN PLAY</span>}
        </div>
      </td>
      <td className="hidden py-2 pr-3 sm:table-cell">
        <span className="px-2 py-0.5 font-pixel text-xs whitespace-nowrap" style={{ background: cat.color }}>
          {cat.label}
        </span>
      </td>
      <td className="hidden py-2 pr-3 font-digits text-lg md:table-cell">{q.puzzleNo !== null ? `#${q.puzzleNo}` : "—"}</td>
      <td className="py-2 pr-3 whitespace-nowrap">
        <Countdown target={q.nextReset} variant="row" rule={q.game.reset} />
      </td>
      <td className="hidden py-2 pr-3 font-digits text-lg sm:table-cell">{q.streak > 0 ? `🔥${q.streak}` : ""}</td>
      <td className="py-2 pr-3 text-right whitespace-nowrap">
        <span className="inline-flex items-center gap-1 align-middle">
          <FavButton on={q.fav} name={q.game.name} onToggle={() => onFav(q.game)} />
          <button
            className="pixel-btn inline-flex h-8 items-center justify-center !px-2 !py-0 !text-[8px]"
            aria-label={`Play ${q.game.name}`}
            onClick={() => onPlay(q.game)}
          >
            Play
          </button>
        </span>
      </td>
    </tr>
  );
}, same);

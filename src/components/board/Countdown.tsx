"use client";

import { memo } from "react";
import { describeReset, formatClock, formatRemaining, type ResetRule } from "@/lib/time";
import { useTick } from "@/lib/useNow";

/**
 * The only thing on the board that updates every second. Reads the shared ticker through a
 * selector so each instance re-renders only when its displayed value (and urgency) changes.
 * Urgency: sun (< 3h), berry (< 1h).
 */
function urgency(secs: number) {
  if (secs < 3600) return { bg: "#EF476F", fg: "#FFFFFF" };
  if (secs < 3 * 3600) return { bg: "#FFD166", fg: "#0E2A33" };
  return { bg: "#EEF9F8", fg: "#0E2A33" };
}

const secsLeft = (target: number, now: number | null) => (now === null ? null : Math.max(0, Math.floor((target - now) / 1000)));

type Props = {
  target: number;
  /** card: boxed "new in HH:MM:SS"; row: compact "4h 05m"; plain: bare HH:MM:SS. */
  variant: "card" | "row" | "plain";
  /** Used for the lazily-computed hover tooltip (Intl is not touched until hovered). */
  rule?: ResetRule;
};

export const Countdown = memo(function Countdown({ target, variant, rule }: Props) {
  // "row" shows h/m above an hour, so quantise to the minute there: one re-render per minute.
  const secs = useTick((now) => {
    const s = secsLeft(target, now);
    return s !== null && variant === "row" && s >= 3600 ? Math.floor(s / 60) * 60 : s;
  });
  const u = secs === null ? urgency(Infinity) : urgency(secs);
  const onEnter = rule
    ? (e: React.MouseEvent<HTMLElement>) => {
        e.currentTarget.title = describeReset(rule, Date.now());
      }
    : undefined;

  if (variant === "plain") {
    return <span className="tabular-nums">{secs === null ? "--:--:--" : formatClock(secs * 1000)}</span>;
  }
  if (variant === "row") {
    return (
      <span className="px-1.5 font-digits text-lg tabular-nums" style={{ background: u.bg, color: u.fg }} onMouseEnter={onEnter}>
        {secs === null ? "--" : formatRemaining(secs * 1000)}
      </span>
    );
  }
  return (
    <div
      className="flex h-11 shrink-0 flex-col justify-center px-2"
      style={{ background: u.bg, color: u.fg, boxShadow: "0 0 0 2px #0E2A33" }}
      onMouseEnter={onEnter}
    >
      <span className="font-pixel text-[10px] leading-none uppercase opacity-80">new in</span>
      <span className="font-digits text-2xl leading-none tabular-nums">{secs === null ? "--:--:--" : formatClock(secs * 1000)}</span>
    </div>
  );
});

import { AvatarStage } from "@/components/players/AvatarStage";
import type { LeaderPlayer, Period, Ranked } from "@/lib/leaderboard";
import { Crown } from "./parts";

const STEP: Record<number, { height: string; color: string }> = {
  1: { height: "h-20", color: "#FFD166" },
  2: { height: "h-14", color: "#B9E4E5" },
  3: { height: "h-11", color: "#FF7A59" },
};
/** Second, first, third from left to right; the list itself stays in rank order. */
const ORDER = ["order-2", "order-1", "order-3"];

export function Podium({
  top,
  period,
  meId,
  champions,
}: {
  top: Ranked<LeaderPlayer>[];
  period: Period;
  meId: string | null;
  champions: Set<string>;
}) {
  return (
    <ol className="flex items-end justify-center gap-2 sm:gap-4" aria-label="Top players">
      {top.map(({ rank, item }, i) => {
        const step = STEP[rank] ?? STEP[3];
        return (
          <li key={item.playerId} className={`flex w-1/3 max-w-44 min-w-0 flex-col items-center gap-1 ${ORDER[i]}`}>
            <span className="flex w-full items-center justify-center gap-1">
              {champions.has(item.playerId) && <Crown />}
              <span className="truncate font-pixel text-sm" style={item.playerId === meId ? { fontWeight: 700 } : undefined}>
                {item.name}
              </span>
              {item.playerId === meId && <span className="sr-only"> (you)</span>}
            </span>
            <AvatarStage avatar={item.avatar} accent={item.color} active={rank === 1} />
            <div
              className={`dither flex w-full flex-col items-center justify-center border-[3px] border-abyss ${step.height}`}
              style={{ backgroundColor: step.color }}
            >
              <span className="font-display text-xs leading-none">
                <span className="sr-only">Rank </span>
                {rank}
              </span>
              <span className="font-digits text-xl leading-none">{item[period].points} pts</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

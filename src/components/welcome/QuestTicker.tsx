import { GAMES } from "@/data/games";
import styles from "@/app/welcome.module.css";

const STARTERS = GAMES.filter((g) => g.starter);

function Row({ hidden, night }: { hidden?: boolean; night?: boolean }) {
  return (
    <div className="flex shrink-0 items-center" aria-hidden={hidden || undefined}>
      {STARTERS.map((g) => (
        <span key={g.id} className={`flex shrink-0 items-center gap-2 whitespace-nowrap px-3 font-pixel text-sm ${night ? "text-foam" : "text-abyss"}`}>
          <span aria-hidden className="text-base leading-none">
            {g.icon}
          </span>
          {g.name}
          <span aria-hidden className={`pl-3 text-[10px] ${night ? "text-aqua" : "text-aqua-deep"}`}>
            ◆
          </span>
        </span>
      ))}
    </div>
  );
}

/**
 * Slim "today's quests" strip pinned near the bottom edge of the title screen: a small label plus the
 * scrolling ticker of starter games. Pauses on hover; static under reduced motion.
 */
export function QuestTicker({ night }: { night?: boolean }) {
  return (
    <div className="pixel-box flex w-full max-w-2xl items-stretch overflow-hidden" style={{ ["--bg" as string]: night ? "#1D5C63" : "#FFF4DE" }}>
      <span className="flex shrink-0 items-center bg-abyss px-2 font-display text-[8px] tracking-widest text-sun sm:px-3 sm:text-[9px]">
        <span className="sm:hidden">★ QUESTS</span>
        <span className="hidden sm:inline">★ TODAY&apos;S QUESTS</span>
      </span>
      <div className={`${styles.marqueeWrap} min-w-0 flex-1 py-1`}>
        <div className={styles.marquee}>
          <Row night={night} />
          <Row hidden night={night} />
        </div>
      </div>
    </div>
  );
}

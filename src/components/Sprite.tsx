import { useId } from "react";
import styles from "@/app/welcome.module.css";

/**
 * Tiny pixel-art sprites drawn as SVG rects from ASCII maps.
 * '.' = transparent; other chars map to colours via the palette (a = accent, overridable).
 */

const BASE: Record<string, string> = {
  k: "#0E2A33", // abyss ink
  w: "#FFFFFF",
  y: "#FFD166", // sun
  o: "#FF7A59", // coral
  r: "#EF476F", // berry
  g: "#5BC27A", // kelp
  l: "#B9E4E5", // aqua light
  d: "#3FA3A8", // aqua deep
  s: "#FFF4DE", // sand
  p: "#9B7EDE", // orchid
  q: "#C9B8F2", // orchid light
};

export const SPRITES = {
  diver: [
    "...kkkkkk...",
    "..kaaaaaak..",
    ".kaaaaaaaak.",
    ".kllllllllkk",
    ".klkllllklkd",
    ".kllllllllkd",
    "..kaaaaaak.d",
    "...kkkkkk..d",
    "..kaaaaaakkk",
    ".kaakaakaak.",
    ".kaaaaaaaak.",
    "..kk....kk..",
  ],
  crab: [
    ".kk......kk.",
    "kaak....kaak",
    "kaaak..kaaak",
    ".kkk....kkk.",
    "..k.k..k.k..",
    "..kkkkkkkk..",
    ".kaaaaaaaak.",
    "kawkaaaawkak",
    "kaaaaaaaaaak",
    ".kaaaaaaaak.",
    "k.kkkkkkkk.k",
    "k.k.k..k.k.k",
  ],
  fish: [
    "....kkkkk.....",
    "..kkaaaaakk..k",
    ".kaaaaaaaaakkk",
    "kawkaaaaaaaaak",
    "kakkaaaaaaaaak",
    "kaaaaaaaaaakkk",
    ".kaaaaaaaaak.k",
    "..kkaaaaakk...",
    "....kkkkk.....",
  ],
  octo: [
    "....kkkk....",
    "..kkaaaakk..",
    ".kaaaaaaaak.",
    ".kaaaaaaaak.",
    "kawkaaaawkak",
    "kakkaaaakkak",
    "kaaaaaaaaaak",
    ".kaaaaaaaak.",
    "kakaakkaakak",
    "kak.kaak.kak",
    ".k..kaak..k.",
    ".....kk.....",
  ],
  coin: ["..kkkk..", ".kyyyyk.", "kyywyyyk", "kywyyyyk", "kyyyyyyk", "kyyyyyyk", ".kyyyyk.", "..kkkk.."],
  star: [
    "....k....",
    "...kyk...",
    "...kyk...",
    "kkkyyykkk",
    ".kyyyyyk.",
    "..kyyyk..",
    ".kyykyyk.",
    ".kyk.kyk.",
    ".kk...kk.",
  ],
  // faceted gem: orchid body, pale top facets, white glint
  gem: [
    "..kkkkk..",
    ".kqqwqpk.",
    "kqqwqqqpk",
    "kpqqqqppk",
    ".kpqqqpk.",
    "..kpqpk..",
    "...kpk...",
    "....k....",
  ],
  gear: [
    "...kk...",
    ".kkddkk.",
    ".kddddk.",
    "kddkkddk",
    "kddkkddk",
    ".kddddk.",
    ".kkddkk.",
    "...kk...",
  ],
  heart: [".kk.kk.", "krrkrrk", "krwrrrk", "krrrrrk", ".krrrk.", "..krk..", "...k..."],
  flame: [
    "...k....",
    "..kok...",
    "..kook..",
    ".kooyok.",
    ".koyyok.",
    "koyyyyok",
    "koywyyok",
    ".koyyok.",
    "..kkkk..",
  ],
  check: ["......kk", ".....kgk", "kk..kgk.", "kgkkgk..", ".kggk...", "..kk...."],
  clock: [
    "..kkkk..",
    ".kwwwwk.",
    "kwwkwwwk",
    "kwwkwwwk",
    "kwwkkkwk",
    "kwwwwwwk",
    ".kwwwwk.",
    "..kkkk..",
  ],
} satisfies Record<string, string[]>;

export type SpriteName = keyof typeof SPRITES;

/* ── Idle animation frames for the avatars ─────────────────────
 * frames[0] is always the base sprite. `seq` is the playback order (indices into frames),
 * one slot per `ms`. Played as a CSS filmstrip (no JS timers, no re-renders). */
type Anim = { frames: string[][]; seq: number[]; ms: number };

/** Copy a sprite, replacing the given rows. */
const patch = (base: string[], rows: Record<number, string>) => base.map((r, i) => rows[i] ?? r);

const ANIM: Partial<Record<SpriteName, Anim>> = {
  diver: {
    frames: [
      SPRITES.diver,
      patch(SPRITES.diver, { 4: ".kllllllllkd", 5: ".klkllllklkd" }), // blink
      patch(SPRITES.diver, { 11: "...kk..kk..." }), // flipper kick
    ],
    seq: [0, 0, 2, 0, 0, 0, 1, 0, 2, 0, 0, 0],
    ms: 260,
  },
  crab: {
    frames: [
      SPRITES.crab,
      patch(SPRITES.crab, { 0: "..kk....kk..", 1: ".kaak..kaak." }), // claws snap shut
      patch(SPRITES.crab, { 11: ".k.k.kk.k.k." }), // scuttle
    ],
    seq: [0, 1, 0, 1, 0, 0, 2, 0, 2, 0],
    ms: 200,
  },
  fish: {
    frames: [
      SPRITES.fish,
      patch(SPRITES.fish, { 1: "..kkaaaaakk.kk", 6: ".kaaaaaaaaak.." }), // tail up
      patch(SPRITES.fish, { 1: "..kkaaaaakk...", 6: ".kaaaaaaaaakkk", 7: "..kkaaaaakk.kk" }), // tail down
    ],
    seq: [0, 1, 0, 2],
    ms: 230,
  },
  octo: {
    frames: [
      SPRITES.octo,
      patch(SPRITES.octo, { 10: "..k.kaak.k.." }), // tentacles in
      patch(SPRITES.octo, { 10: "k...kaak...k" }), // tentacles out
      patch(SPRITES.octo, { 4: "kaakaaaaakak" }), // blink
    ],
    seq: [0, 1, 0, 2, 0, 1, 0, 2, 0, 3, 0, 0],
    ms: 220,
  },
};

function rectsFor(rows: string[], accent: string): React.ReactNode[] {
  const rects: React.ReactNode[] = [];
  rows.forEach((row, y) => {
    // merge horizontal runs of the same colour into one rect
    let x = 0;
    while (x < row.length) {
      const c = row[x];
      let run = 1;
      while (row[x + run] === c) run++;
      if (c !== ".") {
        const fill = c === "a" ? accent : BASE[c] ?? accent;
        rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={run} height={1} fill={fill} />);
      }
      x += run;
    }
  });
  return rects;
}

type SpriteProps = {
  name: SpriteName;
  scale?: number;
  accent?: string;
  className?: string;
  title?: string;
};

export function Sprite({
  name,
  scale = 4,
  accent = "#85CED1",
  className,
  title,
  frame = 0,
}: SpriteProps & {
  /** Optional animation frame (avatars only); 0 = the base sprite. */
  frame?: number;
}) {
  const frames = ANIM[name]?.frames;
  const rows = frames?.[frame] ?? SPRITES[name];
  const w = Math.max(...SPRITES[name].map((r) => r.length));
  const h = SPRITES[name].length;
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={w * scale}
      height={h * scale}
      shapeRendering="crispEdges"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      {rectsFor(rows, accent)}
    </svg>
  );
}

/**
 * Sprite with a looping idle animation (blink, claw snap, tail wiggle, tentacle wave).
 * Pure CSS filmstrip: all frames are laid out in one SVG and a stepped transform slides
 * between them, so there are no timers or React re-renders. Sprites without frames render static.
 */
export function AnimatedSprite({
  name,
  scale = 4,
  accent = "#85CED1",
  className,
  title,
  fast = false,
  phase = 0,
}: SpriteProps & {
  /** Play at double speed (e.g. while hovered). */
  fast?: boolean;
  /** Offset in ms so several sprites do not move in lockstep. */
  phase?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const anim = ANIM[name];
  if (!anim) return <Sprite name={name} scale={scale} accent={accent} className={className} title={title} />;
  const w = Math.max(...SPRITES[name].map((r) => r.length));
  const h = SPRITES[name].length;
  const n = anim.seq.length;
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={w * scale}
      height={h * scale}
      shapeRendering="crispEdges"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      <defs>
        {anim.frames.map((rows, i) => (
          <g key={i} id={`${uid}f${i}`}>
            {rectsFor(rows, accent)}
          </g>
        ))}
      </defs>
      <g
        className={styles.strip}
        style={{
          ["--end" as string]: `${-w * n}px`,
          animationDuration: `${(anim.ms * n) / (fast ? 2 : 1)}ms`,
          animationTimingFunction: `steps(${n})`,
          animationDelay: phase ? `${-phase}ms` : undefined,
        }}
      >
        {anim.seq.map((fi, k) => (
          <use key={k} href={`#${uid}f${fi}`} x={k * w} />
        ))}
      </g>
    </svg>
  );
}

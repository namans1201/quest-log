import { useId, type CSSProperties, type ReactNode } from "react";
import { isAvatarId, type AvatarId } from "@/config/avatars";
import { AVATAR_SPRITES, runsFor, spriteSize, type SpriteDef } from "./sprites";
import styles from "./avatars.module.css";

/**
 * Self-contained animated mini-scenes for the player characters.
 *
 * Motion is CSS only (translate/scale/opacity keyframes in avatars.module.css): no timers, no
 * per-frame React work. Sprite frames play as a stepped CSS filmstrip, like AnimatedSprite in
 * Sprite.tsx. Every character gets the same four layers: a path (travels / turns around), an idle
 * move (bob, pulse, dive), a hover "hype" layer, and the sprite itself.
 * Server-safe: the only hook is useId; rect lists are cached at module level and shared.
 */

type Scene = "sea" | "deep" | "sky" | "arctic";

const SCENE: Record<AvatarId, Scene> = {
  diver: "sea",
  crab: "sea",
  fish: "sea",
  octo: "sea",
  turtle: "sea",
  jelly: "deep",
  seahorse: "sea",
  shark: "sky",
  whale: "sky",
  puffer: "sea",
  star: "sea",
  narwhal: "arctic",
};

const resolve = (avatar: string): AvatarId => (isAvatarId(avatar) ? avatar : "diver");

/* A player may pick (or have saved) a colour that is nearly the colour of their own water, which would
   hide the character. When it is too close, the stage swaps to a contrasting water (see .alt in the CSS). */
const WATER: Record<Scene, number[][]> = {
  sea: [
    [0xcb, 0xee, 0xef],
    [0xaf, 0xe0, 0xe2],
    [0x92, 0xd4, 0xd7],
    [0x7b, 0xc8, 0xcc],
  ],
  deep: [
    [0x3b, 0x9a, 0xa1],
    [0x28, 0x78, 0x7f],
    [0x1d, 0x5c, 0x63],
    [0x15, 0x41, 0x49],
    [0x0e, 0x2a, 0x33],
  ],
  sky: [
    [0x58, 0xb5, 0xba],
    [0x3f, 0xa3, 0xa8],
    [0x2f, 0x8a, 0x90],
    [0x25, 0x74, 0x7b],
  ],
  arctic: [
    [0x3b, 0x78, 0xc8],
    [0x2c, 0x61, 0xa8],
    [0x21, 0x4e, 0x8c],
    [0x1a, 0x3f, 0x74],
  ],
};
function clashesWithWater(accent: string, scene: Scene): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(accent.trim());
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return WATER[scene].some((w) => Math.hypot(rgb[0] - w[0], rgb[1] - w[1], rgb[2] - w[2]) < 70);
}

/* ── cached geometry + rect lists ─────────────────────────────── */
const sizeCache = new Map<AvatarId, { w: number; h: number }>();
function sizeOf(id: AvatarId, def: SpriteDef) {
  let s = sizeCache.get(id);
  if (!s) sizeCache.set(id, (s = spriteSize(def)));
  return s;
}

const frameCache = new Map<string, ReactNode[]>();
function frameRects(id: AvatarId, frame: number, accent: string): ReactNode[] {
  const key = `${id}|${frame}|${accent}`;
  let rects = frameCache.get(key);
  if (!rects) {
    rects = runsFor(AVATAR_SPRITES[id].frames[frame], accent).map((r) => (
      <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
    ));
    frameCache.set(key, rects);
  }
  return rects;
}

/** Stable per-instance offset (ms) so a row of stages does not move in lockstep. */
function hashPhase(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) % 7000;
}

/* ── static icon ──────────────────────────────────────────────── */
export function AvatarIcon({
  avatar,
  accent = "#85CED1",
  scale = 3,
  className,
  title,
  frame = 0,
}: {
  avatar: string;
  accent?: string;
  scale?: number;
  className?: string;
  title?: string;
  /** Which animation frame to draw (0 = neutral pose). */
  frame?: number;
}) {
  const id = resolve(avatar);
  const def = AVATAR_SPRITES[id];
  const { w, h } = sizeOf(id, def);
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
      {frameRects(id, frame < def.frames.length ? frame : 0, accent)}
    </svg>
  );
}

/* ── per-character extras ─────────────────────────────────────── */
const Bubbles = ({ cls }: { cls: string }) => (
  <span className={`${styles.bubs} ${cls}`} aria-hidden>
    <i />
    <i />
    <i />
    <i className={styles.more} />
  </span>
);

/** Scene dressing drawn behind the character. */
function Backdrop({ id, scene }: { id: AvatarId; scene: Scene }) {
  const sky = scene === "sky" || scene === "arctic";
  return (
    <>
      {sky && (
        <>
          <div className={styles.skyBg} />
          {scene === "sky" && <div className={styles.sun} />}
          <div className={`${styles.cloud} ${styles.cloudA}`} />
          <div className={`${styles.cloud} ${styles.cloudB}`} />
          {scene === "arctic" && <div className={styles.ice} />}
        </>
      )}
      <div className={styles.water}>{sky && <div className={styles.crest} />}</div>
      {scene === "deep" && <div className={styles.plankton} />}
      {(scene === "sea" || scene === "deep") && <div className={styles.sand} />}
      {scene === "sea" && id !== "crab" && id !== "star" && (
        <>
          <div className={`${styles.weed} ${styles.weedL}`} />
          <div className={`${styles.weed} ${styles.weedR}`} />
        </>
      )}
      {scene !== "sky" && scene !== "arctic" && (
        <span className={`${styles.bubs} ${styles.worldBubs}`} aria-hidden>
          <i />
          <i />
          <i />
          <i className={styles.more} />
          <i className={styles.more} />
        </span>
      )}
    </>
  );
}

/** Effects that travel with the character (inside the path layer, so they mirror when it turns). */
function Fx({ id }: { id: AvatarId }) {
  switch (id) {
    case "diver":
      return <Bubbles cls={styles.snk} />;
    case "fish":
      return <Bubbles cls={styles.mouth} />;
    case "turtle":
      return <Bubbles cls={styles.mouth} />;
    case "puffer":
      return <Bubbles cls={styles.mouth} />;
    case "whale":
      return (
        <span className={styles.spout} aria-hidden>
          <i className={styles.jet} />
          <b />
          <b />
        </span>
      );
    case "narwhal":
      return <span className={styles.glint} aria-hidden />;
    case "star":
      return (
        <>
          <span className={`${styles.twinkle} ${styles.tw1}`} aria-hidden />
          <span className={`${styles.twinkle} ${styles.tw2}`} aria-hidden />
          <span className={`${styles.twinkle} ${styles.tw3}`} aria-hidden />
        </>
      );
    default:
      return null;
  }
}

/** Effects that follow the character along its path but not its bob (ink cloud, wake on the surface). */
function ActorFx({ id }: { id: AvatarId }) {
  if (id === "octo") return <span className={styles.ink} aria-hidden />;
  if (id === "shark") return <span className={styles.wake} aria-hidden />;
  return null;
}

/* ── the stage ────────────────────────────────────────────────── */
export type AvatarStageProps = {
  avatar: string;
  accent: string;
  /** Hovered / selected: livelier, faster. */
  active?: boolean;
  size?: "card" | "sm";
  /** Start offset (ms). Defaults to a stable hash so neighbours drift apart. */
  phase?: number;
  className?: string;
  /** Accessible name; omit for a decorative stage. */
  title?: string;
};

export function AvatarStage({ avatar, accent, active = false, size = "card", phase, className, title }: AvatarStageProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const id = resolve(avatar);
  const def = AVATAR_SPRITES[id];
  const { w, h } = sizeOf(id, def);
  const scene = SCENE[id];
  const card = size === "card";
  // integer art-pixel size (3 on the card) so every character is drawn at the same scale
  const px = card ? Math.max(2, Math.min(3, Math.floor(88 / w), Math.floor(84 / h))) : 2;
  const n = def.seq.length;
  // frames sit 2 empty columns apart so a neighbouring frame never bleeds into the clip edge
  const stride = w + 2;

  const vars = {
    "--sw": `${w * px}px`,
    "--sh": `${h * px}px`,
    "--px": `${px}px`,
    "--pxn": px,
    "--ph": `${phase ?? hashPhase(uid)}ms`,
    "--n": n,
    "--ms": `${def.ms}ms`,
  } as CSSProperties;

  const cls = [
    styles.stage,
    styles[id],
    styles[scene],
    card ? styles.card : styles.sm,
    active && styles.active,
    clashesWithWater(accent, scene) && styles.alt,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={cls} style={vars} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <Backdrop id={id} scene={scene} />
      <div className={styles.actor}>
        <div className={styles.move}>
          <div className={styles.hype}>
            <svg viewBox={`0 0 ${w} ${h}`} width={w * px} height={h * px} shapeRendering="crispEdges" className={styles.sprite}>
              <defs>
                {def.frames.map((_, i) => (
                  <g key={i} id={`${uid}f${i}`}>
                    {frameRects(id, i, accent)}
                  </g>
                ))}
              </defs>
              <g className={styles.strip} style={{ "--end": `${-stride * n}px` } as CSSProperties}>
                {def.seq.map((fi, k) => (
                  <use key={k} href={`#${uid}f${fi}`} x={k * stride} />
                ))}
              </g>
            </svg>
            <Fx id={id} />
          </div>
        </div>
        <ActorFx id={id} />
      </div>
      {(scene === "sky" || scene === "arctic") && <div className={styles.front} />}
    </div>
  );
}

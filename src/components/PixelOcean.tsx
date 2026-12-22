"use client";

import { useEffect, useRef, useState } from "react";
import {
  BEAM_LEVELS,
  CLOUD,
  DW,
  GLYPH,
  GULL,
  ISLE_R,
  PAL,
  PX,
  ROT_MAX,
  SEA_FRAMES,
  THEMES,
  WAKE_BOW,
  WAKE_L,
  YH,
  YW,
  YWATER,
  buildBeamCones,
  buildDolphin,
  buildFish,
  buildFlare,
  buildHalos,
  buildRayFrames,
  buildRotFrames,
  buildSeaStrips,
  buildWake,
  buildYacht,
  buildYachtReflection,
  clamp,
  hash,
  isleH,
  mix,
  mk,
  paint,
  paintGlow,
  paintIsland,
  rotIndex,
  seaHalf,
  themeForHour,
  type Cvs,
  type FishSprites,
  type OceanTheme,
} from "./welcome/oceanArt";

export type { OceanTheme } from "./welcome/oceanArt";

/**
 * Low-res canvas seascape scaled up with `image-rendering: pixelated` (1 "pixel" = PX css px).
 *
 * Scene: banded sky, a sun (rotating pixel rays + glow) that becomes a crescent moon with twinkling stars,
 * a distant island (layered sand, foam ring, rocks, two palms) with a striped lighthouse whose night light is a
 * rotating stepped-alpha beam cone, a pulsing halo and a shimmering path on the sea, parallax clouds, gulls,
 * four parallax wave rows, a RIGID sailing yacht (one pre-rendered sprite, vertical position low-pass filtered
 * from the wave height under the hull, constant drift, foam wake + reflection blitted separately), small fish
 * with bubbles under the surface and, far off just below the horizon, pairs of big dolphins leaping behind the
 * nearer wave rows (at most two pairs at a time).
 *
 * Performance: everything static (sky, stars, sun/moon disc + glow, island, trees, lighthouse) is painted to
 * an offscreen canvas once per resize / theme change; every moving sprite is pre-rendered (yacht, wake, fish,
 * rotated dolphins, sun-ray frames, beam cones, sea-light strips, halos) and blitted. Particles/bubbles/rings
 * are capped. The rAF loop pauses when the tab is hidden or the canvas is off-screen, and
 * prefers-reduced-motion draws one static frame.
 *
 * Theme: "day" | "night" | "auto" (local hour) persisted in localStorage "questlog:theme". Clicking the sun/moon
 * flips day <-> night; for keyboard / screen-reader users an invisible button sits exactly over the sun/moon
 * (visible focus ring on keyboard focus only). The parent must be `position: relative`; the canvas fills it
 * via `className`.
 *
 * Other interactions (hit-tested in canvas coordinates): click water -> splash + ripple rings,
 * click yacht -> hop + "TOOT!" bubble, click a gull -> it flies off and returns later,
 * pointer move -> sparkle trail.
 */

const STORAGE_KEY = "questlog:theme";
type Mode = "day" | "night" | "auto";
const readMode = (): Mode => {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v === "day" || v === "night" ? v : "auto";
  } catch {
    return "auto";
  }
};
const resolveTheme = (m: Mode): OceanTheme => (m === "day" ? "day" : m === "night" ? "night" : themeForHour(new Date().getHours()));

/** Horizon + wave-row baselines as a fraction of the canvas height. Row 1 is the yacht's lane.
 *  Keep in sync with the title block in app/page.tsx (it must end above the yacht's sail tops). */
const HZ = 0.53;
const LAYERS = [0.53, 0.64, 0.76, 0.88];

type Particle = { x: number; y: number; vx: number; vy: number; life: number; color: string };
type Ring = { x: number; y: number; r: number; max: number; delay: number };
type Gull = { x: number; y: number; baseY: number; vx: number; vy: number; ph: number; state: 0 | 1 | 2; back: number };
type Cloud = { x: number; y: number; s: number; big: boolean };
/** One dolphin leap. `lane` = px below the farthest wave row's surface where it breaches (it is hidden below that
 *  line and by the nearer wave rows drawn after it); `far` picks the hazier sprite set. */
type Leap = { x0: number; dir: 1 | -1; u: number; span: number; h: number; delay: number; dur: number; lane: number; far: 0 | 1; started: boolean };
type Fish = { x: number; d: number; l: number; dir: 0 | 1; sp: number; c: number; sz: 0 | 1; ph: number; bub: number };
type Bubble = { x: number; y: number; vy: number; ph: number; l: number; big: boolean };
type Hit = { kind: "gull"; gull: Gull } | { kind: "yacht" } | { kind: "sun" } | { kind: "water" } | { kind: "sky" };

const MAXP = 360;
const MAXBUB = 18;
const MAXPAIRS = 2;

export function PixelOcean({
  className,
  onTheme,
}: {
  className?: string;
  /** Called whenever the sky theme is set (initial pick, then on every toggle / hour change). */
  onTheme?: (theme: OceanTheme, night: boolean) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cbRef = useRef(onTheme);
  const toggleRef = useRef<() => void>(() => {});
  const kbToggleRef = useRef<() => void>(() => {});
  const [night, setNight] = useState(false);
  /** Sun/moon centre + diameter in css px (relative to the canvas), for the keyboard-only toggle button. */
  const [orb, setOrb] = useState<{ x: number; y: number; d: number } | null>(null);
  useEffect(() => {
    cbRef.current = onTheme;
  });

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d", { alpha: false })!;
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduce = mql.matches;

    let W = 0;
    let H = 0;
    let cssW = 1;
    let cssH = 1;
    let hz = 0; // horizon y
    let seaDrop = 0; // tall phone screens: drop the sea a little so the island clears the stacked title buttons
    let t = 55; // time in 60fps frames (starts at a pleasant beam phase for the static frame)
    let ldt = 1;
    let mode: Mode = readMode();
    let theme: OceanTheme = resolveTheme(mode);
    let T = THEMES[theme];

    // simulation state
    const particles: Particle[] = [];
    const rings: Ring[] = [];
    const bubbles: Bubble[] = [];
    let gulls: Gull[] = [];
    let clouds: Cloud[] = [];
    let fishes: Fish[] = [];
    let pairs: Leap[][] = [];
    const drawList: Leap[] = [];
    let nextPair = 140 + Math.random() * 160;
    let yx = 0;
    let ySm = 0;
    let yInit = false;
    let hopT = 0;
    let bubbleUntil = 0;
    let fade = 0;
    const starSeed = Array.from({ length: 96 }, () => ({ x: Math.random(), y: Math.random() * 0.92 }));
    let starList: { x: number; y: number }[] = [];
    let ys: Int16Array[] = [];
    const sun = { x: 0, y: 0, r: 10, reach: 18 };
    const lamp = { x: 0, y: 0 };
    const isle = { x: 0, r: ISLE_R, base: 0 };
    const ybox = { x: 0, y: 0 };
    const timeouts = new Set<number>();

    // offscreen layers / pre-rendered sprites
    let bg: Cvs = mk(1, 1);
    let yachtA: Cvs = mk(1, 1);
    let yachtB: Cvs = mk(1, 1);
    let yachtRefl: Cvs = mk(1, 1);
    let wakeTrail: Cvs[] = [];
    let wakeBow: Cvs[] = [];
    let cloudBig: Cvs = mk(1, 1);
    let cloudSmall: Cvs = mk(1, 1);
    let gullC: Cvs[] = [];
    let fishSpr: FishSprites = [];
    let dolSets: Cvs[][][] = []; // [far 0|1][dir][tilt]
    let rayFrames: Cvs[] = [];
    let halos: Cvs[] = [];
    let flare: Cvs = mk(1, 1);
    let beamCones: Cvs[][] = [];
    let beamCy = 0;
    let seaStrips: Cvs[] = [];
    const bubS = mk(1, 1);
    bubS.g.fillStyle = "#EEF9F8";
    bubS.g.fillRect(0, 0, 1, 1);
    const bubL = mk(3, 3);
    bubL.g.fillStyle = "#EEF9F8";
    for (const [x, y] of [[1, 0], [0, 1], [2, 1], [1, 2]]) bubL.g.fillRect(x, y, 1, 1);
    const bubbleC = mk(25, 15);
    {
      const g = bubbleC.g;
      g.fillStyle = PAL.k;
      g.fillRect(0, 0, 25, 13);
      g.clearRect(0, 0, 1, 1);
      g.clearRect(24, 0, 1, 1);
      g.clearRect(0, 12, 1, 1);
      g.clearRect(24, 12, 1, 1);
      g.fillStyle = "#FFFFFF";
      g.fillRect(1, 1, 23, 11);
      g.fillStyle = PAL.k;
      g.fillRect(6, 13, 3, 1);
      g.fillRect(7, 14, 1, 1);
      g.fillStyle = "#FFFFFF";
      g.fillRect(7, 12, 1, 1);
      g.fillRect(7, 13, 1, 1);
      let gx = 4;
      for (const ch of "TOOT!") {
        const gl = GLYPH[ch];
        g.fillStyle = ch === "!" ? PAL.o : PAL.k;
        gl.forEach((row, y) => {
          [...row].forEach((c, x) => {
            if (c === "#") g.fillRect(gx + x, 4 + y, 1, 1);
          });
        });
        gx += gl[0].length + 1;
      }
    }

    /* ── static rebuilds ─────────────────────────────────────── */
    const rebuildSprites = () => {
      const yDim = T.dim * 0.35;
      yachtA = buildYacht(0, T.windows, yDim);
      yachtB = buildYacht(1, T.windows, yDim);
      yachtRefl = buildYachtReflection(yachtA);
      ({ trail: wakeTrail, bow: wakeBow } = buildWake(T.night ? "#BFD4FF" : "#FFFFFF"));
      cloudBig = mk(20, 8);
      cloudSmall = mk(10, 4);
      CLOUD.forEach((row, yy) =>
        [...row].forEach((ch, xx) => {
          if (ch !== "w") return;
          const col = yy === 3 ? T.cloudShade : T.cloud;
          cloudBig.g.fillStyle = col;
          cloudBig.g.fillRect(xx * 2, yy * 2, 2, 2);
          cloudSmall.g.fillStyle = col;
          cloudSmall.g.fillRect(xx, yy, 1, 1);
        }),
      );
      gullC = GULL.map((rows) => {
        const s = mk(7, 3);
        paint(s.g, rows, { k: T.ink, w: "#FFFFFF" });
        return s;
      });
      fishSpr = buildFish(T.fish, T.night ? "#0A1330" : PAL.k);
      // far dolphins are hazed toward the horizon colour (deeper lanes = nearer = less haze)
      const haze = T.sky[T.sky.length - 1];
      dolSets = [0.3, 0.5].map((k) =>
        buildRotFrames(buildDolphin(mix(T.dolphin.body, haze, k), mix(T.dolphin.belly, haze, k * 0.5), mix(T.dolphin.line, haze, Math.min(0.75, k * 1.2)))),
      );
      halos = buildHalos();
      flare = buildFlare();
    };

    /** Beam cones + sea-light strips depend on the canvas size as well as the theme. */
    const rebuildLight = () => {
      ({ cones: beamCones, cy: beamCy } = buildBeamCones(Math.min(W * 0.34, 80), T.beam / 0.5));
      seaStrips = T.seaLight ? buildSeaStrips(Math.max(8, Math.ceil(H - hz))) : [];
    };

    const rebuildBg = () => {
      bg = mk(W, H);
      const g = bg.g;
      // sky bands with a 1px checker dither on each seam
      const n = T.sky.length;
      const skyH = Math.ceil(hz) + 6;
      for (let i = 0; i < n; i++) {
        const y0 = Math.floor((skyH * i) / n);
        const y1 = Math.floor((skyH * (i + 1)) / n);
        g.fillStyle = T.sky[i];
        g.fillRect(0, y0, W, y1 - y0);
        if (i > 0) {
          g.fillStyle = T.sky[i - 1];
          for (let x = 0; x < W; x += 2) g.fillRect(x + (i % 2), y0, 1, 1);
          g.fillStyle = T.sky[i];
          for (let x = 0; x < W; x += 2) g.fillRect(x + ((i + 1) % 2), y0 - 1, 1, 1);
        }
      }

      // sun / moon: fixed inset (css px) from the top AND right edges, measured to the disc edge.
      // The rays/glow extend `reach` px further but always stay inside the canvas.
      const o = T.orb;
      const small = cssW < 640;
      sun.r = small ? 7 : 10;
      sun.reach = sun.r + (small ? 6 : 8);
      const inset = small ? 32 : 56;
      sun.x = Math.round(W - inset / (cssW / W) - sun.r);
      sun.y = Math.round(inset / (cssH / H) + sun.r);
      const r = sun.r;

      // stars (static; twinkle overlay is drawn per frame), kept clear of the orb
      starList = [];
      if (T.stars) {
        const cnt = Math.round(clamp((W * hz) / 1100, 24, 96) * T.stars);
        for (let i = 0; i < Math.min(cnt, starSeed.length); i++) {
          const sx = Math.floor(starSeed[i].x * W);
          const sy = Math.floor(starSeed[i].y * hz * 0.95);
          if ((sx - sun.x) ** 2 + (sy - sun.y) ** 2 < (sun.reach + 3) ** 2) continue;
          starList.push({ x: sx, y: sy });
        }
        for (let i = 0; i < starList.length; i++) {
          g.fillStyle = i % 5 === 0 ? "#FFFFFF" : i % 3 === 0 ? "#BFD4FF" : "#DDF2F1";
          g.fillRect(starList[i].x, starList[i].y, 1, 1);
        }
      }

      paintGlow(g, sun.x, sun.y, r, sun.reach, o.glow, o.kind === "moon" ? 0.2 : 0.3);
      if (o.kind === "sun") {
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            const d = dx * dx + dy * dy;
            if (d > r * r) continue;
            g.fillStyle = d > (r - 1.5) ** 2 ? o.rim : dx + dy < -r * 0.7 && d < (r - 2.5) ** 2 ? o.hi : o.core;
            g.fillRect(sun.x + dx, sun.y + dy, 1, 1);
          }
        }
        rayFrames = buildRayFrames(r, sun.reach, o.ray, o.rayDim);
      } else {
        // crescent: disc minus an offset disc, faint earthshine on the dark side, a few craters
        const cutX = Math.round(r * 0.55);
        const cutY = -Math.round(r * 0.25);
        const cutR = r * 0.86;
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            const d = dx * dx + dy * dy;
            if (d > r * r) continue;
            const cut = (dx - cutX) ** 2 + (dy - cutY) ** 2 <= cutR * cutR;
            if (cut) {
              g.globalAlpha = 0.14;
              g.fillStyle = o.glow;
            } else {
              g.fillStyle = d > (r - 1.5) ** 2 ? o.rim : o.core;
            }
            g.fillRect(sun.x + dx, sun.y + dy, 1, 1);
            g.globalAlpha = 1;
          }
        }
        g.fillStyle = "#D8C9A0";
        for (const [cx, cy, s] of [[-0.62, 0.1, 2], [-0.35, -0.5, 1], [-0.45, 0.55, 1]] as const) {
          const px = sun.x + Math.round(cx * r);
          const py = sun.y + Math.round(cy * r);
          const dx = px - sun.x;
          const dy = py - sun.y;
          if ((dx - cutX) ** 2 + (dy - cutY) ** 2 > cutR * cutR && dx * dx + dy * dy < (r - 2) ** 2) g.fillRect(px, py, s, s);
        }
        rayFrames = [];
      }

      // island: layered sand, grass cap, rocks, two palms and the lighthouse
      // narrow screens: tuck the island toward the right so it doesn't sit behind the centred buttons
      const sh = (c: string) => (T.dim ? mix(c, "#0A1330", T.dim) : c);
      const ix = W < 260 ? Math.round(W * 0.66) : Math.max(32, Math.round(W * 0.3));
      isle.x = ix;
      isle.base = Math.round(hz) + 2;
      const lp = paintIsland(g, ix, isle.base, sh);
      lamp.x = lp.x;
      lamp.y = lp.y;

      // keyboard toggle sits exactly over the sun / moon disc
      const sc = cssW / W;
      const ob = { x: Math.round((sun.x + 0.5) * sc * 10) / 10, y: Math.round((sun.y + 0.5) * sc * 10) / 10, d: Math.round((2 * sun.r + 1) * sc) };
      setOrb((prev) => (prev && prev.x === ob.x && prev.y === ob.y && prev.d === ob.d ? prev : ob));
      rebuildLight();
    };

    const initActors = () => {
      const count = W > 200 ? 3 : 2;
      gulls = Array.from({ length: count }, (_, i) => {
        const dir = i % 2 ? -1 : 1;
        const baseY = hz * (0.14 + 0.1 * i + Math.random() * 0.06);
        return { x: Math.random() * W, y: baseY, baseY, vx: dir * (0.09 + Math.random() * 0.08), vy: 0, ph: Math.random() * 6, state: 0 as const, back: 0 };
      });
      clouds = [
        { x: W * 0.05, y: hz * 0.1, s: 0.035, big: false },
        { x: W * 0.4, y: hz * 0.2, s: 0.045, big: false },
        { x: W * 0.8, y: hz * 0.14, s: 0.03, big: false },
        { x: W * 0.15, y: hz * 0.3, s: 0.09, big: true },
        { x: W * 0.55, y: hz * 0.38, s: 0.07, big: true },
        { x: W * 0.9, y: hz * 0.26, s: 0.08, big: true },
      ];
      yx = W * 0.22;
      // 5-8 fish spread over the four wave rows (small ones far away, bigger ones near)
      const per = W > 200 ? [1, 2, 2, 2] : [1, 1, 1, 2];
      const maxD = [14, 14, 14, 12];
      fishes = [];
      per.forEach((cnt, l) => {
        for (let i = 0; i < cnt; i++) {
          fishes.push({
            x: Math.random() * W,
            d: 5 + Math.random() * (maxD[l] - 5),
            l,
            dir: Math.random() > 0.5 ? 1 : 0,
            sp: 0.12 + Math.random() * 0.22,
            c: Math.floor(Math.random() * 3),
            sz: l >= 2 ? 1 : 0,
            ph: Math.random() * 6,
            bub: 80 + Math.random() * 500,
          });
        }
      });
    };

    const alloc = () => {
      ys = LAYERS.map(() => new Int16Array(W + 2));
    };

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      cssW = Math.max(1, r.width);
      cssH = Math.max(1, r.height);
      const nw = Math.max(1, Math.ceil(r.width / PX));
      const nh = Math.max(1, Math.ceil(r.height / PX));
      if (nw === W && nh === H) return;
      const first = W === 0;
      W = nw;
      H = nh;
      seaDrop = H / W > 1.7 ? 0.045 : 0;
      hz = H * (HZ + seaDrop);
      canvas.width = W;
      canvas.height = H;
      ctx.imageSmoothingEnabled = false;
      alloc();
      yInit = false;
      rebuildBg();
      if (first) {
        rebuildSprites();
        initActors();
      } else {
        yx = clamp(yx, -20, W + 20);
        for (const gl of gulls) gl.baseY = Math.min(gl.baseY, hz * 0.4);
        for (const c of clouds) c.y = Math.min(c.y, hz * 0.45);
        for (const f of fishes) f.x = clamp(f.x, 3, W - 3);
        pairs = [];
      }
      if (reduce || !running) draw();
    };

    const applyTheme = (next: OceanTheme, flash: boolean) => {
      theme = next;
      T = THEMES[theme];
      if (W) {
        rebuildSprites();
        rebuildBg();
      }
      if (flash && !reduce) fade = 1;
      setNight(T.night);
      cbRef.current?.(theme, T.night);
      if (W && (reduce || !running)) draw();
    };

    const setMode = (m: Mode) => {
      mode = m;
      try {
        window.localStorage.setItem(STORAGE_KEY, m);
      } catch {
        /* storage blocked: the choice just lasts for this visit */
      }
      applyTheme(resolveTheme(m), true);
    };
    toggleRef.current = () => setMode(T.night ? "day" : "night");
    kbToggleRef.current = () => {
      sparkle(sun.x, sun.y, 16);
      toggleRef.current();
    };

    /* ── helpers ─────────────────────────────────────────────── */
    const splash = (x: number, y: number, n: number, power = 1) => {
      if (reduce) return;
      for (let i = 0; i < n && particles.length < MAXP; i++) {
        const a = Math.PI + Math.random() * Math.PI;
        const sp = (0.5 + Math.random() * 1.5) * power;
        particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 1.4, life: 36 + Math.random() * 20, color: Math.random() > 0.3 ? "#FFFFFF" : T.waves[1] });
      }
    };
    const ripple = (x: number, y: number) => {
      if (reduce) return;
      for (let i = 0; i < 3 && rings.length < 12; i++) rings.push({ x, y, r: 0, max: 14 + i * 4 + Math.random() * 4, delay: i * 7 });
    };
    const sparkle = (x: number, y: number, n: number) => {
      if (reduce) return;
      for (let i = 0; i < n && particles.length < MAXP; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 0.4 + Math.random() * 0.9;
        particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.3, life: 26 + Math.random() * 14, color: Math.random() > 0.5 ? "#FFD166" : "#FFFFFF" });
      }
    };
    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        timeouts.delete(id);
        fn();
      }, ms);
      timeouts.add(id);
    };

    const computeWaves = () => {
      for (let l = 0; l < 4; l++) {
        const a = ys[l];
        const base = H * (LAYERS[l] + seaDrop);
        const amp = 2 + l;
        const speed = (l + 1) * 0.02;
        const k = 0.06 - l * 0.008;
        const ph = t * speed;
        const ph2 = t * speed * 1.7;
        for (let x = 0; x < W; x++) a[x] = Math.round(base + Math.sin(x * k + ph + l) * amp + Math.sin(x * 0.17 + ph2));
      }
    };

    const drawLayer = (l: number, x0: number, x1: number) => {
      const a = ys[l];
      ctx.fillStyle = T.waves[l];
      let x = x0;
      while (x < x1) {
        const y = a[x];
        let e = x + 1;
        while (e < x1 && a[e] === y) e++;
        ctx.fillRect(x, y, e - x, H - y);
        x = e;
      }
      ctx.fillStyle = l < 2 ? T.crest[0] : T.crest[1];
      for (x = x0; x < x1; x++) {
        const y = a[x];
        if (a[x > 0 ? x - 1 : 0] > y || a[x < W - 1 ? x + 1 : W - 1] > y) ctx.fillRect(x, y, 1, 1);
      }
    };

    /** Lighthouse beams: two opposite arms rotating around the lamp. An arm heading toward the viewer
     *  (sin > 0) is short in the sky and lands on the sea; |cos| sets how far it swings sideways. */
    const beamState = (p: number) => {
      const sweep = Math.cos(p);
      const k = Math.sqrt(Math.max(0, Math.sin(p)));
      // swing as far as the screen allows on each side of the lamp (the island hugs the right edge on phones)
      const reach = clamp(sweep >= 0 ? W - 6 - lamp.x : lamp.x - 6, 10, Math.min(W * 0.45, 120));
      const pyh = Math.min(H * 0.93, hz + (H - hz) * (0.1 + 0.78 * (1 - Math.abs(sweep)) ** 1.4));
      return { sweep, k, bx: lamp.x + sweep * reach, pyh, len: Math.abs(sweep) * Math.min(W * 0.34, 70) };
    };

    const hitTest = (x: number, y: number): Hit => {
      for (const g of gulls) if (g.state !== 2 && Math.abs(x - g.x) < 6 && Math.abs(y - g.y) < 5) return { kind: "gull", gull: g };
      if (x >= ybox.x - 2 && x <= ybox.x + YW + 2 && y >= ybox.y - 2 && y <= ybox.y + YH + 1) return { kind: "yacht" };
      if ((x - sun.x) ** 2 + (y - sun.y) ** 2 <= (sun.r + 5) ** 2) return { kind: "sun" };
      return y >= hz - 2 ? { kind: "water" } : { kind: "sky" };
    };

    /* ── update + draw ───────────────────────────────────────── */
    /** Y of a leap's water line at column x (its lane, below the farthest wave row's surface). */
    const laneY = (L: Leap, x: number) => ys[0][clamp(Math.round(x), 0, W - 1)] + L.lane;

    /** A pair of dolphins breaching together: same direction, slightly offset in position, lane and timing. */
    const spawnPair = () => {
      const gap = H * (LAYERS[1] - LAYERS[0]);
      const lane = 4 + Math.random() * Math.max(1, gap * 0.9 - 4);
      const dir: 1 | -1 = Math.random() > 0.5 ? 1 : -1;
      const span = clamp(W * 0.12, 22, 38) * (0.85 + Math.random() * 0.3);
      const sep = 13 + Math.random() * 10;
      const foot = span + sep;
      // random spot in open water, steering clear of the island when there is room to
      let lo = 6;
      for (let tries = 0; tries < 8; tries++) {
        lo = 6 + Math.random() * Math.max(0, W - 12 - foot);
        if (W < 160 || lo + foot + DW * 0.5 < isle.x - isle.r - 2 || lo - DW * 0.5 > isle.x + isle.r + 2) break;
      }
      const h = 12 + Math.random() * 8;
      const dur = 74 + Math.random() * 18;
      const mkLeap = (lead: boolean): Leap => {
        const ln = clamp(lane + (lead ? 0 : (Math.random() - 0.3) * 4), 3, gap * 0.95);
        return {
          x0: dir === 1 ? (lead ? lo + sep : lo) : lead ? lo + span : lo + span + sep,
          dir,
          u: 0,
          span: lead ? span : span * (0.88 + Math.random() * 0.14),
          h: lead ? h : h * (0.78 + Math.random() * 0.2),
          delay: lead ? 0 : 7 + Math.random() * 16,
          dur: lead ? dur : dur * (0.92 + Math.random() * 0.14),
          lane: ln,
          far: ln < gap * 0.45 ? 1 : 0,
          started: false,
        };
      };
      pairs.push([mkLeap(true), mkLeap(false)]);
    };

    /** Advance one leap; returns true when it has landed. */
    const stepLeap = (L: Leap, dt: number) => {
      if (L.delay > 0) {
        L.delay -= dt;
        return false;
      }
      if (!L.started) {
        L.started = true;
        splash(L.x0, laneY(L, L.x0), 4, 0.3);
      }
      L.u += dt / L.dur;
      if (L.u >= 1) {
        const ex = L.x0 + L.dir * L.span;
        splash(ex, laneY(L, ex), 5, 0.34);
        return true;
      }
      return false;
    };

    const update = (dt: number) => {
      // clouds
      for (const c of clouds) {
        c.x += c.s * dt;
        if (c.x > W + 22) c.x = -22;
      }
      // yacht: constant drift, wraps
      yx += 0.07 * dt;
      if (yx > W + 20) yx = -20;
      if (hopT > 0) hopT = Math.max(0, hopT - dt);

      // gulls
      for (const g of gulls) {
        if (g.state === 0) {
          g.x += g.vx * dt;
          g.y = g.baseY + Math.sin(t * 0.03 + g.ph) * 2;
          if (g.x > W + 8) g.x = -8;
          else if (g.x < -8) g.x = W + 8;
        } else if (g.state === 1) {
          g.x += g.vx * dt;
          g.y += g.vy * dt;
          if (g.x < -12 || g.x > W + 12 || g.y < -10) {
            g.state = 2;
            g.back = t + 300 + Math.random() * 300;
          }
        } else if (t > g.back) {
          g.state = 0;
          const dir = Math.random() > 0.5 ? 1 : -1;
          g.vx = dir * (0.09 + Math.random() * 0.08);
          g.x = dir > 0 ? -8 : W + 8;
          g.y = g.baseY;
        }
      }
      // fish swim, flip at the edges, now and then blow a few bubbles
      for (const f of fishes) {
        f.x += (f.dir === 0 ? 1 : -1) * f.sp * dt;
        if (f.x > W - 3) {
          f.x = W - 3;
          f.dir = 1;
        } else if (f.x < 3) {
          f.x = 3;
          f.dir = 0;
        }
        f.bub -= dt;
        if (f.bub <= 0) {
          f.bub = 320 + Math.random() * 520;
          const cnt = 1 + Math.floor(Math.random() * 3);
          for (let i = 0; i < cnt && bubbles.length < MAXBUB; i++) {
            bubbles.push({ x: f.x + (f.dir === 0 ? 4 : -4), y: ys[f.l][clamp(Math.round(f.x), 0, W - 1)] + f.d - i * 3, vy: -(0.2 + Math.random() * 0.12), ph: Math.random() * 6, l: f.l, big: Math.random() < 0.3 });
          }
        }
      }
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.y += b.vy * dt;
        if (b.y <= ys[b.l][clamp(Math.round(b.x), 0, W - 1)] + 1) bubbles.splice(i, 1);
      }
      // distant dolphin pairs: a new pair every ~2-9 s (random), never more than MAXPAIRS at once
      if (pairs.length < MAXPAIRS && t >= nextPair) {
        spawnPair();
        nextPair = t + 110 + Math.random() * 430;
      }
      for (let i = pairs.length - 1; i >= 0; i--) {
        let alive = false;
        for (const L of pairs[i]) if (L.u < 1 && !stepLeap(L, dt)) alive = true;
        if (!alive) pairs.splice(i, 1);
      }
      // particles, rings
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 0.06 * dt;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        if (r.delay > 0) r.delay -= dt;
        else r.r += 0.45 * dt;
        if (r.r >= r.max) rings.splice(i, 1);
      }
      if (fade > 0) fade = Math.max(0, fade - dt / 24);
    };

    /** Re-cover the part of a dolphin below its lane line with the far water row's colour (same colour as the
     *  row itself, so only the sprite disappears) and give the lane line crest pixels like the row above. */
    const drawLaneWater = (lo: number, hi: number, off: number) => {
      const a0 = ys[0];
      const a1 = ys[1];
      ctx.fillStyle = T.waves[0];
      for (let x = lo; x < hi; x++) {
        const y = a0[x] + off;
        const h = a1[x] - y + 2;
        if (h > 0) ctx.fillRect(x, y, 1, h);
      }
      ctx.fillStyle = T.crest[0];
      for (let x = lo; x < hi; x++) {
        const y = a0[x];
        if (a0[x > 0 ? x - 1 : 0] > y || a0[x < W - 1 ? x + 1 : W - 1] > y) ctx.fillRect(x, y + off, 1, 1);
      }
    };

    /** Distant dolphin pairs: sprites blitted just after the far wave row, then hidden below their lane line.
     *  The nearer wave rows are drawn afterwards, so they overlap the dolphins. Far lanes first, near lanes on top. */
    const drawPairs = () => {
      drawList.length = 0;
      for (const p of pairs) for (const L of p) if (L.started && L.delay <= 0 && L.u < 1) drawList.push(L);
      for (let i = 1; i < drawList.length; i++) {
        const L = drawList[i];
        let j = i - 1;
        while (j >= 0 && drawList[j].lane > L.lane) {
          drawList[j + 1] = drawList[j];
          j--;
        }
        drawList[j + 1] = L;
      }
      for (const L of drawList) {
        const x = L.x0 + L.dir * L.span * L.u;
        const arc = 4 * L.h * L.u * (1 - L.u);
        const y = laneY(L, x) - arc;
        const ang = clamp(Math.atan2(-4 * L.h * (1 - 2 * L.u), L.span), -ROT_MAX, ROT_MAX);
        const fr = dolSets[L.far][L.dir === 1 ? 0 : 1][rotIndex(ang)].c;
        const fx = Math.round(x - fr.width / 2);
        ctx.drawImage(fr, fx, Math.round(y - fr.height / 2));
        drawLaneWater(clamp(fx, 0, W), clamp(fx + fr.width, 0, W), L.lane);
      }
    };

    /** Foam lapping the sand where the island meets the sea (follows the far wave row), plus foam at both tips. */
    const drawIsleFoam = () => {
      const a = ys[0];
      const ph = Math.floor(t / 11);
      ctx.fillStyle = T.night ? "#BFD4FF" : "#FFFFFF";
      for (let dx = -isle.r - 3; dx <= isle.r + 3; dx++) {
        const x = isle.x + dx;
        if (x < 0 || x >= W) continue;
        const y = a[x];
        const sandTop = isle.base - isleH(dx);
        if (Math.abs(dx) <= isle.r) {
          if (y - 1 < sandTop) continue;
          if ((x + ph) % 3 !== 0) {
            ctx.globalAlpha = 0.95;
            ctx.fillRect(x, y - 1, 1, 1);
          }
          if ((x + ph) % 2 === 0 && y - 2 >= sandTop) {
            ctx.globalAlpha = 0.5;
            ctx.fillRect(x, y - 2, 1, 1);
          }
        } else {
          ctx.globalAlpha = 0.7;
          if ((x + ph) % 2 === 0) ctx.fillRect(x, y, 1, 1);
          if ((x + ph) % 3 === 1) ctx.fillRect(x, y + 1, 1, 1);
        }
      }
      ctx.globalAlpha = 1;
    };

    const drawFish = (l: number) => {
      for (const f of fishes) {
        if (f.l !== l) continue;
        const s = fishSpr[f.sz][f.c][f.dir][Math.floor((t + f.ph * 9) / 9) % 2].c;
        const x = Math.round(f.x);
        const y = ys[l][clamp(x, 0, W - 1)] + f.d + Math.round(Math.sin(t * 0.04 + f.ph) * 1.3);
        ctx.drawImage(s, x - (s.width >> 1), y);
      }
    };

    /** Blit a 2-row slab of a strip, leaving the yacht untouched. */
    const blitSlab = (src: HTMLCanvasElement, sy: number, x: number, y: number, w: number) => {
      const bx0 = ybox.x;
      const bx1 = ybox.x + YW;
      if (y + 2 > ybox.y && y < ybox.y + YH && x + w > bx0 && x < bx1) {
        if (x < bx0) ctx.drawImage(src, 0, sy, bx0 - x, 2, x, y, bx0 - x, 2);
        if (x + w > bx1) ctx.drawImage(src, bx1 - x, sy, x + w - bx1, 2, bx1, y, x + w - bx1, 2);
        return;
      }
      ctx.drawImage(src, 0, sy, w, 2, x, y, w, 2);
    };

    /** The beam's footprint on the water: a cached shimmer strip (soft dithered body, dashes, glints) sheared along
     *  the line from the island to where the beam lands, in stepped-alpha slabs, plus glints on the wave crests. */
    const drawSeaLight = (p: number) => {
      const b = beamState(p);
      if (b.k < 0.06 || !seaStrips.length) return;
      const span = b.pyh - hz;
      if (span < 4) return;
      const strip = seaStrips[Math.floor(t / 9) % SEA_FRAMES].c;
      const sw = strip.width;
      const half = sw >> 1;
      let lastA = -1;
      for (let y = Math.ceil(hz) + 3; y <= b.pyh; y += 2) {
        const d = Math.round(y - hz);
        if (d > strip.height - 2) break;
        const s = (y - hz) / span;
        const cx = Math.round(lamp.x + (b.bx - lamp.x) * s);
        const al = Math.round(b.k * (s < 0.1 ? 0.5 : s > 0.9 ? 0.45 : s > 0.78 ? 0.75 : 1) * 4) / 4;
        if (al <= 0) continue;
        if (al !== lastA) {
          ctx.globalAlpha = al;
          lastA = al;
        }
        blitSlab(strip, d, cx - half, y, sw);
      }
      // glints on the crests of the wave rows the path crosses
      const step = Math.floor(t / 7);
      ctx.globalAlpha = b.k;
      ctx.fillStyle = "#FFFBE6";
      for (let l = 0; l < 4; l++) {
        const a = ys[l];
        const yl = H * (LAYERS[l] + seaDrop);
        if (yl - hz > span + 3) break;
        const sl = Math.max(0, (yl - hz) / span);
        const spanX = Math.abs(b.bx - lamp.x) * (4 / span) + 6 + seaHalf(yl - hz);
        const cx = lamp.x + (b.bx - lamp.x) * Math.min(1, sl);
        const xa = Math.max(0, Math.floor(cx - spanX));
        const xb = Math.min(W - 1, Math.ceil(cx + spanX));
        for (let x = xa; x <= xb; x++) {
          const y = a[x];
          const s = (y - hz) / span;
          if (s < 0 || s > 1) continue;
          const c = lamp.x + (b.bx - lamp.x) * s;
          if (Math.abs(x - c) > seaHalf(y - hz)) continue;
          if (!(a[x > 0 ? x - 1 : 0] > y || a[x < W - 1 ? x + 1 : W - 1] > y)) continue;
          const hv = hash(x * 13 + l * 71 + step * 331);
          if (hv > 520) continue;
          if (x >= ybox.x && x < ybox.x + YW && y >= ybox.y && y < ybox.y + YH) continue;
          ctx.fillRect(x, y, hv < 60 ? 2 : 1, 1);
          if (hv < 28) {
            ctx.fillRect(x, y - 1, 1, 1); // twinkle: a little cross
            ctx.fillRect(x - 1, y, 1, 1);
          }
        }
      }
      ctx.globalAlpha = 1;
    };

    const draw = () => {
      if (!W) return;
      computeWaves();
      ctx.drawImage(bg.c, 0, 0);

      // sun rays (stepped rotation through pre-rendered frames) / twinkling stars at night
      if (rayFrames.length) {
        const f = rayFrames[Math.floor(t / 22) % rayFrames.length].c;
        ctx.drawImage(f, sun.x - (f.width >> 1), sun.y - (f.height >> 1));
      }
      if (starList.length) {
        ctx.fillStyle = "#FFFFFF";
        const k = Math.floor(t / 28);
        for (let i = 0; i < starList.length; i++) {
          if ((i + k) % 6 !== 0) continue;
          const { x: sx, y: sy } = starList[i];
          ctx.fillRect(sx - 1, sy, 3, 1);
          ctx.fillRect(sx, sy - 1, 1, 3);
        }
      }

      // lighthouse light: two opposite beam cones (cached stepped-alpha sprites, length stepped by how side-on the
      // arm is), a pulsing halo, and a lens flare while an arm points at the viewer
      const phase = t * 0.016;
      let front = 0;
      if (beamCones.length) {
        for (let a = 0; a < 2; a++) {
          const b = beamState(phase + a * Math.PI);
          if (b.k > front) front = b.k;
          const lv = Math.round(Math.abs(b.sweep) * BEAM_LEVELS) - 1;
          if (lv < 0) continue;
          const spr = beamCones[b.sweep >= 0 ? 0 : 1][Math.min(BEAM_LEVELS - 1, lv)].c;
          ctx.globalAlpha = 0.55 + 0.45 * (Math.round(b.k * 3) / 3);
          ctx.drawImage(spr, b.sweep >= 0 ? lamp.x + 1 : lamp.x - spr.width, lamp.y - beamCy);
        }
        ctx.globalAlpha = 1;
      }
      if (halos.length) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 0.12);
        const hs = halos[T.night ? Math.min(halos.length - 1, Math.floor(pulse * halos.length)) : 1].c;
        ctx.globalAlpha = T.night ? Math.min(1, 0.6 + 0.3 * pulse + 0.15 * front) : 0.3;
        ctx.drawImage(hs, lamp.x - (hs.width >> 1), lamp.y - (hs.height >> 1));
        if (T.night && front > 0.15) {
          ctx.globalAlpha = Math.round(front * 4) / 4;
          ctx.drawImage(flare.c, lamp.x - 6, lamp.y - 6);
        }
        ctx.globalAlpha = 1;
      }
      if (Math.floor(t / 20) % 2 === 0) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(lamp.x - 1, lamp.y, 2, 1);
      }

      // clouds (far then near)
      for (const c of clouds) {
        const s = c.big ? cloudBig.c : cloudSmall.c;
        ctx.drawImage(s, Math.round(c.x), Math.round(c.y));
      }
      // gulls
      for (const g of gulls) {
        if (g.state === 2) continue;
        const f = Math.floor((t + g.ph * 10) / (g.state === 1 ? 3 : 14)) % 2;
        ctx.drawImage(gullC[f].c, Math.round(g.x) - 3, Math.round(g.y) - 1);
      }

      // water row 0 (+ island foam), the distant dolphin pairs (hidden below their lane, overlapped by the nearer
      // rows drawn next), then its fish
      drawLayer(0, 0, W);
      drawIsleFoam();
      drawPairs();
      drawFish(0);

      // water row 1 is the yacht's lane
      drawLayer(1, 0, W);
      {
        const a = ys[1];
        const x0 = Math.round(yx) - (YW >> 1);
        // low-pass filtered average of the wave height under the hull -> gentle bob, no tilt, no shear
        let sum = 0;
        let n = 0;
        for (let i = 3; i < YW - 2; i += 3) {
          sum += a[clamp(x0 + i, 0, W - 1)];
          n++;
        }
        const target = sum / n - YWATER;
        if (!yInit) {
          ySm = target;
          yInit = true;
        } else {
          ySm += (target - ySm) * (1 - Math.exp(-ldt / 55));
        }
        const hop = hopT > 0 ? Math.round(Math.sin((1 - hopT / 30) * Math.PI) * 7) : 0;
        const y0 = Math.round(ySm) - hop;
        ctx.drawImage(Math.floor(t / 14) % 2 ? yachtB.c : yachtA.c, x0, y0); // one whole-sprite blit
        ybox.x = x0;
        ybox.y = y0;
        const xa = clamp(x0, 0, W);
        const xb = clamp(x0 + YW, 0, W);
        if (xb > xa) drawLayer(1, xa, xb); // water laps over the hull
        // reflection: the same sprite, mirrored + rippled + faded, hung from the water line column by column
        {
          const rh = yachtRefl.c.height;
          for (let i = 0; i < yachtRefl.c.width; i += 2) {
            const x = x0 - 1 + i;
            if (x < 0 || x >= W) continue;
            ctx.drawImage(yachtRefl.c, i, 0, 2, rh, x, a[x] + 1, 2, rh);
          }
        }
        // foam wake streaming off the stern (follows the wave line) and a small bow wave
        {
          const wf = Math.floor(t / 10) % 2;
          const tr = wakeTrail[wf].c;
          for (let i = 0; i < WAKE_L; i += 2) {
            const x = x0 + 4 - WAKE_L + i;
            if (x < 0 || x >= W) continue;
            ctx.drawImage(tr, i, 0, 2, tr.height, x, a[x] - 1, 2, tr.height);
          }
          const bx = x0 + 25;
          if (bx >= 0 && bx < W - WAKE_BOW) ctx.drawImage(wakeBow[wf].c, bx, a[bx + 2] - 1);
        }
        // speech bubble
        if (t < bubbleUntil || (reduce && bubbleUntil > 0)) {
          const by = y0 - 17 - (Math.floor(t / 10) % 2);
          ctx.drawImage(bubbleC.c, Math.round(yx) - 4 - 7, by);
        }
      }
      drawFish(1);

      drawLayer(2, 0, W);
      drawFish(2);

      drawLayer(3, 0, W);
      drawFish(3);

      // moonlit lighthouse path on the water
      if (T.seaLight) {
        drawSeaLight(phase);
        drawSeaLight(phase + Math.PI);
      }

      // bubbles
      ctx.globalAlpha = 0.85;
      for (const b of bubbles) {
        const bx = Math.round(b.x + Math.sin(t * 0.1 + b.ph) * 1.2);
        if (b.big) ctx.drawImage(bubL.c, bx - 1, Math.round(b.y) - 1);
        else ctx.drawImage(bubS.c, bx, Math.round(b.y));
      }
      ctx.globalAlpha = 1;

      // ripple rings (dotted ellipses)
      for (const r of rings) {
        if (r.delay > 0 || r.r < 1) continue;
        const rx = r.r;
        const ry = Math.max(1, r.r * 0.36);
        ctx.fillStyle = r.r < r.max * 0.6 ? "#FFFFFF" : T.waves[0];
        const n = Math.max(10, Math.floor(rx * 3));
        for (let i = 0; i < n; i++) {
          if (i % 3 === 2) continue;
          const a = (i / n) * Math.PI * 2;
          ctx.fillRect(Math.round(r.x + Math.cos(a) * rx), Math.round(r.y + Math.sin(a) * ry), 1, 1);
        }
      }
      // particles
      for (const p of particles) {
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
      }
      if (fade > 0) {
        ctx.globalAlpha = fade * 0.6;
        ctx.fillStyle = T.fade;
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
      }
    };

    /* ── loop control ────────────────────────────────────────── */
    let raf = 0;
    let running = false;
    let visible = true;
    let last = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (last && now - last < 15) return; // cap at ~60fps on high-refresh screens
      const dt = last ? Math.min(3, (now - last) / 16.667) : 1;
      last = now;
      ldt = dt;
      t += dt;
      update(dt);
      draw();
    };
    const sync = () => {
      const should = !reduce && visible && !document.hidden;
      if (should && !running) {
        running = true;
        last = 0;
        raf = requestAnimationFrame(frame);
      } else if (!should && running) {
        running = false;
        cancelAnimationFrame(raf);
      }
      if (reduce) draw();
    };

    /* ── pointer interaction ─────────────────────────────────── */
    const toLocal = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
    };
    let cursor = "";
    const setCursor = (c: string) => {
      if (c !== cursor) {
        cursor = c;
        canvas.style.cursor = c;
      }
    };
    setCursor("crosshair");

    let lastSpark = 0;
    const onMove = (e: PointerEvent) => {
      const p = toLocal(e);
      const h = hitTest(p.x, p.y);
      setCursor(h.kind === "gull" || h.kind === "yacht" || h.kind === "sun" ? "pointer" : "crosshair");
      const now = performance.now();
      if (now - lastSpark < 30 || reduce) return;
      lastSpark = now;
      if (particles.length < MAXP) particles.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 0.4, vy: -0.2 - Math.random() * 0.3, life: 30, color: Math.random() > 0.5 ? "#FFD166" : "#FFFFFF" });
    };
    const onLeave = () => setCursor("crosshair");
    const onDown = (e: PointerEvent) => {
      const p = toLocal(e);
      const h = hitTest(p.x, p.y);
      switch (h.kind) {
        case "gull": {
          const g = h.gull;
          const dir = g.x < W / 2 ? -1 : 1;
          g.state = 1;
          g.vx = dir * 2;
          g.vy = -0.9;
          sparkle(g.x, g.y, 8);
          if (reduce) {
            g.state = 2;
            g.back = Infinity;
            later(() => {
              g.state = 0;
              g.x = clamp(g.x, 0, W);
              g.y = g.baseY;
              draw();
            }, 6000);
            draw();
          }
          break;
        }
        case "yacht":
          if (!reduce) hopT = 30;
          bubbleUntil = t + 100;
          splash(Math.round(yx), ys[1][clamp(Math.round(yx), 0, W - 1)], 12, 0.8);
          // horn puffs
          if (!reduce)
            for (let i = 0; i < 4; i++) particles.push({ x: yx + 4, y: ybox.y + 12, vx: 0.2 + Math.random() * 0.3, vy: -0.3 - Math.random() * 0.3, life: 30 + Math.random() * 12, color: "#FFFFFF" });
          if (reduce) {
            bubbleUntil = 1;
            draw();
            later(() => {
              bubbleUntil = 0;
              draw();
            }, 1600);
          }
          break;
        case "sun":
          sparkle(sun.x, sun.y, 16);
          toggleRef.current();
          break;
        case "water":
          splash(p.x, p.y, 28);
          ripple(p.x, p.y);
          break;
        default:
          sparkle(p.x, p.y, 10);
      }
    };
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointerleave", onLeave);

    // "auto" follows the local hour while the page stays open
    const recheckAuto = () => {
      if (mode !== "auto") return;
      const next = resolveTheme("auto");
      if (next !== theme) applyTheme(next, true);
    };
    const hourTimer = window.setInterval(recheckAuto, 60_000);
    const onVis = () => {
      recheckAuto();
      sync();
    };
    document.addEventListener("visibilitychange", onVis);
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      mode = readMode();
      applyTheme(resolveTheme(mode), true);
    };
    window.addEventListener("storage", onStorage);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      sync();
    });
    io.observe(canvas);
    const onReduce = () => {
      reduce = mql.matches;
      sync();
    };
    mql.addEventListener("change", onReduce);
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);


    resize();
    setNight(T.night);
    cbRef.current?.(theme, T.night);
    sync();

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      mql.removeEventListener("change", onReduce);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("storage", onStorage);
      window.clearInterval(hourTimer);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerleave", onLeave);
      timeouts.forEach((id) => window.clearTimeout(id));
      timeouts.clear();
    };
  }, []);

  return (
    <>
      <canvas ref={ref} className={`pixelated ${className ?? ""}`} aria-hidden />
      {/* Invisible keyboard / screen-reader twin of the clickable sun/moon: sits exactly over the disc, takes no
          pointer events (mouse clicks go to the canvas), and shows a ring only on keyboard focus. */}
      {orb && (
        <button
          type="button"
          aria-pressed={night}
          aria-label={night ? "Switch to day" : "Switch to night"}
          data-night={night}
          onClick={() => kbToggleRef.current()}
          className="pointer-events-none absolute z-30 rounded-full bg-transparent p-0 outline-none focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-solid focus-visible:outline-abyss focus-visible:ring-4 focus-visible:ring-white data-[night=true]:focus-visible:outline-sand data-[night=true]:focus-visible:ring-abyss"
          style={{ left: orb.x - orb.d / 2, top: orb.y - orb.d / 2, width: orb.d, height: orb.d }}
        />
      )}
    </>
  );
}

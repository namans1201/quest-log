import type { AvatarId } from "@/config/avatars";

/**
 * Pixel art for the 12 player characters. Plain data + tiny helpers, no React.
 *
 * Every sprite is drawn FACING RIGHT (swimmers are flipped by CSS when they turn around) and has
 * exactly 4 frames played in an 8-slot sequence, so all twelve share the same rhythm.
 *
 * Frames are built from FILL shapes: `Canvas.done()` adds the dark ink outline around whatever was
 * painted, so silhouettes stay clean on every frame. Palette keys:
 *   '.' transparent     '~' erase               k / e  ink (outlined / eye)
 *   K ink WITHOUT an outline around it (thin lines)       w  white
 *   A accent WITHOUT an outline (thin tentacles)
 *   a  the player's accent   b  accent shade   h  accent highlight   H  highlight, no outline
 *   f skin  n cream belly  p blush  y sun  o coral  r berry  g kelp  G deep kelp
 *   l aqua light  d aqua deep  m slate  t tan
 */

export type SpriteDef = {
  /** frames[0] is the neutral pose (used for static icons and reduced motion). */
  frames: string[][];
  /** Playback order (indices into frames), one slot per `ms`. */
  seq: number[];
  /** Milliseconds per slot at idle speed. */
  ms: number;
};

const INK = "#0E2A33";
const FIXED: Record<string, string> = {
  k: INK,
  K: INK,
  e: INK,
  w: "#FFFFFF",
  f: "#FFD9B8",
  n: "#FFF4DE",
  p: "#FF9BA8",
  y: "#FFD166",
  o: "#FF7A59",
  r: "#EF476F",
  g: "#5BC27A",
  G: "#3E9A5C",
  l: "#B9E4E5",
  d: "#3FA3A8",
  m: "#8FB3BA",
  t: "#E2C58F",
};

function mix(hex: string, to: string, amt: number): string {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const c = [0, 1, 2].map((i) => Math.round(p(hex, i) + (p(to, i) - p(hex, i)) * amt));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

const colourCache = new Map<string, Record<string, string>>();
/** Colour table for one accent (cached). */
export function paletteFor(accent: string): Record<string, string> {
  let t = colourCache.get(accent);
  if (!t) {
    const h = mix(accent, "#FFFFFF", 0.45);
    t = { ...FIXED, a: accent, A: accent, b: mix(accent, INK, 0.28), h, H: h };
    colourCache.set(accent, t);
  }
  return t;
}

export type Run = { x: number; y: number; w: number; fill: string };

/** Horizontal runs of one colour merged into a single rect each. */
export function runsFor(rows: string[], accent: string): Run[] {
  const pal = paletteFor(accent);
  const out: Run[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const c = row[x];
      let w = 1;
      while (row[x + w] === c) w++;
      if (c !== ".") out.push({ x, y, w, fill: pal[c] ?? accent });
      x += w;
    }
  });
  return out;
}

/* ───────────────────────── tiny pixel canvas ───────────────────────── */

class Canvas {
  readonly g: string[][];
  readonly w: number;
  readonly h: number;
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.g = Array.from({ length: h }, () => Array<string>(w).fill("."));
  }
  px(x: number, y: number, c: string) {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.g[y][x] = c === "~" ? "." : c;
    return this;
  }
  rect(x: number, y: number, w: number, h: number, c: string) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c);
    return this;
  }
  /** Filled ellipse; (cx, cy) are in cell units, so 7.5 is the middle of cell 7. */
  ell(cx: number, cy: number, rx: number, ry: number, c: string) {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.px(x, y, c);
      }
    return this;
  }
  /** Paint ascii rows ('.' leaves the cell alone, '~' erases). */
  art(x: number, y: number, rows: string[]) {
    rows.forEach((r, j) => [...r].forEach((c, i) => c !== "." && this.px(x + i, y + j, c)));
    return this;
  }
  /** Underside shading: any accent cell with nothing underneath turns to the shade colour. */
  shade() {
    const below = (x: number, y: number) => (y + 1 >= this.h ? "." : this.g[y + 1][x]);
    const marks: [number, number][] = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) if (this.g[y][x] === "a" && below(x, y) === ".") marks.push([x, y]);
    for (const [x, y] of marks) this.g[y][x] = "b";
    return this;
  }
  /** Add the ink outline (4-neighbour) and return the finished rows. */
  done(): string[] {
    const o = this.g.map((r) => r.slice());
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.g[y][x] !== ".") continue;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const c = this.g[y + dy]?.[x + dx];
          if (c && c !== "." && c !== "K" && c !== "A" && c !== "H") {
            o[y][x] = "k";
            break;
          }
        }
      }
    return o.map((r) => r.join(""));
  }
}

/** Mirror an ascii patch left/right. */
const flipH = (rows: string[]) => rows.map((r) => [...r].reverse().join(""));

/** Every character cycles its 4 frames through the same 8-slot sequence shape. */
const SEQ_STD = [0, 1, 2, 3, 0, 1, 2, 3];

/* ─────────────────────────────── DIVER ─────────────────────────────── */
/** A horizontal swimmer: two legs scissor-kick, snorkel on top (bubbles are added by CSS). */
function diver(f: number): string[] {
  const c = new Canvas(22, 15);
  const k1 = [-1, 0, 1, 0][f];
  const k2 = -k1;
  // legs + long flippers behind the body
  c.rect(5, 7 + k1, 3, 2, "a");
  c.art(1, 6 + k1, ["yyyy.", "yyyyy", "yyyy."]);
  c.rect(5, 10 + k2, 3, 2, "a");
  c.art(1, 9 + k2, ["yyyy.", "yyyyy", "yyyy."]);
  c.ell(10.5, 9, 4.6, 2.7, "a"); // torso
  c.rect(8, 5, 6, 2, "m"); // air tank lying along the back
  c.art(8, 5, ["lll"]);
  c.art(14, 5, ["y"]);
  c.ell(17.2, 8.5, 3.5, 3.5, "a"); // hood
  c.art(14, 6, ["hh"]);
  c.art(16, 7, ["KKKKK", "KlllK", "KllwK", "KKKKK"]); // mask
  if (f === 2) c.art(17, 8, ["KKK", "KKK"]); // blink
  c.art(16, 11, ["ffff"]);
  // snorkel
  c.art(15, 1, ["y", "K", "K", "K", "K"]);
  // arm reaching forward
  c.art(13, 12 + (f === 1 || f === 3 ? 0 : 1), ["aaaa", ".fff"]);
  return c.shade().done();
}

/* ─────────────────────────────── CRAB ─────────────────────────────── */
/** Pincers: a forked claw whose upper finger snaps shut (f=0 open wide, 1/3 half, 2 shut). */
const CLAW_OPEN = ["a....aa", "aa..aaa", "aaa.aaa", "aaaaaa.", ".aaaa..", "..aa..."];
const CLAW_HALF = [".a..aaa", "aa..aaa", "aaa.aaa", "aaaaaa.", ".aaaa..", "..aa..."];
const CLAW_SHUT = ["...aaa.", "..aaaaa", "aaaakaa", "aaaakaa", ".aaaa..", "..aa..."];
function crab(f: number): string[] {
  const W = 22;
  const c = new Canvas(W, 16);
  c.ell(11, 10, 5.6, 3.6, "a"); // shell
  // eyes on stalks
  for (const ex of [8, 12]) {
    c.rect(ex + 1, 5, 1, 3, "a");
    c.art(ex, 2, ["www", "wew", "www"]);
  }
  c.art(8, 8, ["hh"]);
  c.art(9, 11, ["K..K", ".KK."]); // smile
  c.px(7, 11, "p");
  c.px(14, 11, "p");
  // claws on short arms
  const claw = [CLAW_OPEN, CLAW_HALF, CLAW_SHUT, CLAW_HALF][f];
  c.rect(4, 8, 4, 3, "a");
  c.rect(W - 8, 8, 4, 3, "a");
  c.art(1, 2, claw);
  c.art(W - 8, 2, flipH(claw));
  // scuttling legs
  const legs = f % 2 === 0 ? [".K.K.K", "K.K.K."] : ["K.K.K.", ".K.K.K"];
  c.art(5, 14, legs);
  c.art(W - 11, 14, flipH(legs));
  return c.shade().done();
}

/* ─────────────────────────────── FISH ─────────────────────────────── */
const FISH_TAIL = [
  ["aa....", "aaa...", ".aaaa.", "..aaaa", ".aaaa.", "aaa...", "aa...."], // spread
  ["aa....", "aaa...", ".aaa..", "..aaaa", "..aaa.", ".aaaa.", "..aaaa"], // up
  ["aa....", "aaa...", ".aaaa.", "..aaaa", ".aaaa.", "aaa...", "aa...."],
  ["..aaaa", ".aaaa.", "..aaa.", "..aaaa", ".aaa..", "aaa...", "aa...."], // down
];
function fish(f: number): string[] {
  const c = new Canvas(20, 14);
  c.ell(11.5, 7.5, 6.2, 4.4, "a");
  c.art(1, 4, FISH_TAIL[f]);
  // dorsal fin flutters
  c.art(9 + (f === 1 ? 1 : 0), 2, ["bbbb", ".bbb"]);
  // belly + stripes
  c.art(8, 10, ["nnnnnnn"]);
  c.rect(9, 5, 1, 4, "b");
  c.rect(13, 5, 1, 4, "b");
  // eye + gill + mouth
  c.art(14, 5, ["ww", "we"]);
  c.px(17, 8, "K");
  c.px(14, 8, "p");
  c.art(11, 5, ["hh"]);
  // pectoral fin
  c.art(10 + (f % 2), 9, ["bb"]);
  return c.shade().done();
}

/* ─────────────────────────────── OCTO ─────────────────────────────── */
function octo(f: number): string[] {
  const c = new Canvas(20, 19);
  const ph = f * 1.57;
  // legs first so the head overlaps them
  for (const lx of [2, 5, 8, 11, 14]) {
    for (let y = 11; y < 17; y++) {
      const sway = Math.round(Math.sin(y * 0.95 + ph + lx * 0.4) * 1.3 * ((y - 9) / 6));
      const x = lx + 1 + sway;
      c.px(x, y, "a");
      if (y < 15) c.px(x + 1, y, "a");
    }
  }
  c.ell(9.5, 7, 6.8, 6, "a"); // mantle
  c.art(5, 3, ["hhh", "h.."]);
  for (const ex of [4, 11]) c.art(ex, 6, ["www", "wwe"]);
  c.art(3, 10, ["pp"]);
  c.art(15, 10, ["pp"]);
  c.art(8, 10, ["K.K", ".K."]);
  if (f === 3) {
    // blink
    c.art(4, 6, ["aaa", "KKK"]);
    c.art(11, 6, ["aaa", "KKK"]);
  }
  return c.shade().done();
}

/* ─────────────────────────────── TURTLE ─────────────────────────────── */
/** Draw a flipper as a short thick stroke from its root to a tip. */
function stroke(c: Canvas, x0: number, y0: number, x1: number, y1: number, w: number, ch: string) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= n; i++) {
    const t = n === 0 ? 0 : i / n;
    c.rect(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), w, w, ch);
  }
}
function turtle(f: number): string[] {
  const c = new Canvas(22, 17);
  const sweep = [-4, -1, 3, -1][f]; // front flipper paddles back, down, forward, down
  stroke(c, 12, 10, 12 + sweep, 14, 2, "t");
  c.rect(12 + sweep, 14, 3, 2, "t");
  stroke(c, 6, 10, 6 - Math.round(sweep * 0.5), 13, 2, "t");
  c.rect(1, 8, 4, 2, "t"); // tail
  c.ell(9.5, 10, 7.6, 6, "a"); // shell
  c.rect(0, 10, 22, 7, "~");
  c.rect(3, 10, 13, 1, "b"); // shell rim
  // front + back flippers root, in front of the rim
  stroke(c, 12, 11, 12 + sweep, 14, 2, "t");
  c.rect(12 + sweep, 14, 3, 2, "t");
  stroke(c, 6, 11, 6 - Math.round(sweep * 0.5), 13, 2, "t");
  // plates
  c.art(6, 5, ["hh"]);
  for (const x of [7, 10, 13]) c.rect(x, 6, 1, 4, "b");
  c.art(7, 7, ["bbbbbbb"]);
  // head
  c.ell(17.5, 8.5, 3.2, 2.8, "t");
  c.rect(15, 8, 2, 3, "t");
  c.art(18, 7, f === 3 ? ["KK"] : ["we"]);
  c.art(19, 10, ["K"]);
  return c.shade().done();
}

/* ─────────────────────────────── JELLY ─────────────────────────────── */
function jelly(f: number): string[] {
  const c = new Canvas(18, 20);
  // bell breathes: relaxed, squeezing, squeezed, springing out
  const [rx, ry] = [
    [6.8, 5.2],
    [5.9, 5.6],
    [5.0, 6.0],
    [6.4, 4.9],
  ][f];
  c.ell(9, 7.2, rx, ry, "a");
  c.rect(0, 12, 18, 8, "~");
  // scalloped skirt
  for (const x of f === 2 ? [5, 8, 11] : [4, 6, 8, 10, 12, 14]) c.px(x, 12, "a");
  // face
  c.art(6, 6, ["K.K"]);
  c.art(5, 8, ["p"]);
  c.art(12, 8, ["p"]);
  c.art(8, 8, ["KK"]);
  c.art(6, 3, ["hhh", "h"]);
  // trailing tentacles: thin accent lines that ripple, plus two longer ribbons
  const trail = [0, 1.5, 3, 4.5][f];
  for (const [tx, len] of [
    [5, 5],
    [7, 6],
    [9, 5],
    [11, 6],
    [13, 5],
  ]) {
    for (let y = 13; y < 13 + len; y++) {
      const sway = Math.round(Math.sin(y * 0.8 + trail + tx) * 1.2);
      c.px(tx + sway, y, y > 10 + len ? "H" : "A");
    }
  }
  return c.shade().done();
}

/* ─────────────────────────────── SEAHORSE ─────────────────────────────── */
function seahorse(f: number): string[] {
  const c = new Canvas(20, 26);
  // head, snout, neck, chest, tail stem
  c.ell(9, 6, 3.7, 3.4, "a");
  c.rect(11, 6, 5, 2, "a");
  c.ell(9, 10.5, 3.2, 2.6, "a");
  c.ell(9.6, 14, 4.6, 4.2, "a");
  c.ell(8, 18, 2.6, 2.6, "a");
  // curling tail: an open ring that loosens and tightens
  const span = [4.2, 3.4, 4.2, 4.9][f];
  const R = 3.1;
  const cx = 8.5;
  const cy = 22;
  for (let i = 0; i <= 14; i++) {
    const a = -Math.PI / 2 - (i / 14) * span;
    const r = R * (1 - (i / 14) * 0.3);
    c.rect(Math.round(cx + Math.cos(a) * r - 1), Math.round(cy + Math.sin(a) * r * 0.9 - 1), 2, 2, "a");
  }
  c.art(5, 2, ["b.b.b"]); // crown
  c.art(6, 3, ["hh"]);
  // belly plates + dorsal fin
  c.art(11, 12, ["nn", "nn", "nn", "nn"]);
  for (const y of [13, 15, 17]) c.art(7, y, ["bbb"]);
  c.art(2 + (f % 2), 12, ["hh", "hh", "hh", "hh"]);
  // face
  c.art(9, 5, ["we"]);
  c.px(8, 8, "p");
  c.px(15, 6, "K");
  return c.shade().done();
}

/* ─────────────────────────────── SHARK ─────────────────────────────── */
function shark(f: number): string[] {
  const c = new Canvas(23, 15);
  c.ell(12.5, 9, 8.4, 3.9, "a");
  // dorsal fin (tilts a little)
  const tilt = f === 1 ? 1 : f === 3 ? -1 : 0;
  c.art(10 + tilt, 1, ["..a", ".aa", ".aaa", "aaaa", "aaaaa"]);
  // tail: caudal fin swings
  const tail = [
    ["aa.", "aaa", ".aaa", "..aaa", ".aaa.", "aaa", "aa."],
    ["aa..", "aaa.", ".aaa", "..aa", "..aaa", "..aaa", "...aa"],
    ["aa.", "aaa", ".aaa", "..aaa", ".aaa.", "aaa", "aa."],
    ["...aa", "..aaa", "..aaa", "..aa", ".aaa", "aaa.", "aa.."],
  ][f];
  c.art(1, 4, tail);
  // pectoral fin
  c.art(11, 12, ["aaa", ".aaa", "..aa"]);
  // countershaded belly
  for (let y = 10; y < 14; y++) for (let x = 5; x < 21; x++) if (c.g[y][x] === "a") c.g[y][x] = "n";
  // face
  c.art(17, 7, ["we"]);
  c.art(14, 8, ["K", "K", "K"]);
  c.art(15, 8, ["K", "K"]);
  c.px(12, 7, "h");
  if (f === 3) {
    c.art(18, 11, ["wKw", ".K."]);
  } else {
    c.art(18, 11, ["KKK"]);
  }
  return c.done();
}

/** A raised tail: slim stem topped by a V-shaped fluke. */
const FLUKE = ["aa...aa", "aaa.aaa", ".aaaaa.", "..aaa..", "..aaa.."];
function fluke(c: Canvas, x: number, y: number, stemTo: number) {
  c.art(x, y, FLUKE);
  c.rect(x + 2, y + 5, 3, Math.max(0, stemTo - (y + 5)), "a");
}

/* ─────────────────────────────── WHALE ─────────────────────────────── */
function whale(f: number): string[] {
  const c = new Canvas(23, 18);
  c.ell(13.5, 10.5, 8.5, 5.8, "a");
  c.rect(0, 15, 23, 3, "~");
  fluke(c, 1, 3 + [0, -1, 0, 1][f], 12);
  // belly + throat grooves
  for (let y = 12; y < 16; y++) for (let x = 7; x < 23; x++) if (c.g[y][x] === "a") c.g[y][x] = "n";
  c.art(14, 12, ["KKKK"]);
  c.art(15, 13, ["KKK"]);
  // blowhole, eye, flipper, smile
  c.art(12, 5, ["bb"]);
  c.art(18, 9, f === 3 ? ["KK"] : ["we"]);
  c.px(18, 11, "p");
  c.art(20, 11, ["K"]);
  c.art(9, 13, ["bbb", ".bb"]);
  c.art(9, 6, ["hhh"]);
  return c.shade().done();
}

/* ─────────────────────────────── PUFFER ─────────────────────────────── */
/** n: 0 deflated, 1 half, 2 full and spiky. tail: 0/1 flicks the tail. */
function puffer(n: 0 | 1 | 2, tail: 0 | 1 = 0): string[] {
  const c = new Canvas(23, 23);
  const cx = 12.5;
  const cy = 11.5;
  const rx = [4.6, 5.5, 6.2][n];
  const ry = [3.5, 4.8, 6.2][n];
  c.ell(cx, cy, rx, ry, "a");
  // tail fin
  const ty = tail ? 1 : 0;
  const tx = Math.round(cx - rx) - 4;
  c.art(tx, 9 + ty, ["aa.", "aaa", ".aa"]);
  c.art(tx, 12 - ty, [".aa", "aaa", "aa."]);
  c.rect(tx + 2, 11, 3, 1, "a");
  // spikes grow with the puff: none, short nubs, long spikes
  if (n > 0) {
    const len = n === 1 ? 1 : 2;
    const dirs = n === 1 ? 10 : 14;
    for (let i = 0; i < dirs; i++) {
      const a = (i / dirs) * Math.PI * 2 + 0.15;
      if (Math.cos(a) < -0.75) continue; // tail side
      for (let s = 1; s <= len; s++) {
        const x = Math.round(cx - 0.5 + Math.cos(a) * (rx + s * 0.9));
        const y = Math.round(cy - 0.5 + Math.sin(a) * (ry + s * 0.9));
        c.px(x, y, n === 2 && s === len ? "K" : "b");
      }
    }
  }
  // belly + face
  const bellyTop = Math.round(cy + ry * 0.3);
  for (let y = bellyTop; y < c.h; y++) for (let x = 0; x < c.w; x++) if (c.g[y][x] === "a") c.g[y][x] = "n";
  const ex = Math.round(cx + rx * 0.3);
  const ey = Math.round(cy - ry * 0.35);
  if (n === 2) c.art(ex - 1, ey - 1, ["www", "wew", "www"]);
  else c.art(ex, ey, ["ww", "we"]);
  c.art(Math.round(cx + rx * 0.72), Math.round(cy + ry * 0.25), n === 2 ? ["K", "K"] : ["K"]);
  c.px(ex - 2, ey + 3, "p");
  c.art(Math.round(cx - rx * 0.5), ey - 1, ["hh"]);
  return c.shade().done();
}

/* ─────────────────────────────── STAR ─────────────────────────────── */
function star(f: number): string[] {
  const c = new Canvas(20, 20);
  const cx = 10;
  const cy = 10.4;
  // per-arm reach: the lower arms take turns stepping forward so it crawls
  const reach = [
    [1, 1, 1, 1, 1],
    [1, 1.06, 1.18, 0.9, 1.06],
    [1.05, 1, 1, 1, 1],
    [1, 1.06, 0.9, 1.18, 1.06],
  ][f];
  const rot = [0, 0.1, 0, -0.1][f];
  const R = 8.6;
  const r = 3.7;
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const outer = i % 2 === 0;
    const ang = -Math.PI / 2 + rot + (i * Math.PI) / 5;
    const rad = outer ? R * reach[i / 2] : r;
    pts.push([cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad]);
  }
  const inside = (px: number, py: number) => {
    let hit = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i];
      const [xj, yj] = pts[j];
      if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) if (inside(x + 0.5, y + 0.5)) c.px(x, y, "a");
  // texture dots down each arm
  for (let i = 0; i < 5; i++) {
    const ang = -Math.PI / 2 + rot + (i * 2 * Math.PI) / 5;
    for (const k of [0.56, 0.8]) {
      const x = Math.round(cx - 0.5 + Math.cos(ang) * R * reach[i] * k);
      const y = Math.round(cy - 0.5 + Math.sin(ang) * R * reach[i] * k);
      if (c.g[y]?.[x] === "a") c.px(x, y, "h");
    }
  }
  // face
  if (f === 3) c.art(7, 8, ["K.K"]);
  else c.art(7, 8, ["we.we"]);
  c.art(9, 11, ["KK"]);
  c.px(6, 10, "p");
  c.px(13, 10, "p");
  return c.shade().done();
}

/* ─────────────────────────────── NARWHAL ─────────────────────────────── */
function narwhal(f: number): string[] {
  const c = new Canvas(24, 17);
  c.ell(10, 10, 6.4, 5.5, "a"); // body
  c.ell(12.8, 9, 3.8, 4.4, "a"); // bulbous forehead
  fluke(c, 1, 4 + [0, -1, 0, 1][f], 12);
  c.rect(5, 11, 3, 2, "a");
  // countershade belly
  for (let y = 12; y < 16; y++) for (let x = 5; x < 18; x++) if (c.g[y][x] === "a") c.g[y][x] = "n";
  // spiral tusk: diagonal bands that twist from frame to frame
  for (let x = 16; x < 23; x++) {
    for (let y = 8; y <= 9; y++) {
      const band = (((x - y + f) % 4) + 4) % 4 < 2;
      c.px(x, y, x === 22 ? "w" : band ? "n" : "y");
    }
  }
  // face + spots + flipper + blowhole
  c.art(13, 6, ["ww", "we"]);
  c.art(13, 9, ["p"]);
  c.art(15, 11, ["K"]);
  c.art(7, 6, ["bb.b"]);
  c.art(10, 8, ["b", ".", ".b"]);
  c.art(6, 9, ["b.b"]);
  c.art(8, 4, ["hhh"]);
  c.art(9 + (f % 2), 12, ["bbb", ".bb"]);
  c.art(11, 4, ["bb"]);
  return c.shade().done();
}

const frames4 = (fn: (f: number) => string[]) => [0, 1, 2, 3].map(fn);

export const AVATAR_SPRITES: Record<AvatarId, SpriteDef> = {
  diver: { frames: frames4(diver), seq: [0, 1, 0, 3, 0, 1, 2, 3], ms: 200 },
  crab: { frames: frames4(crab), seq: SEQ_STD, ms: 170 },
  fish: { frames: frames4(fish), seq: [0, 1, 2, 3, 0, 1, 2, 3], ms: 170 },
  octo: { frames: frames4(octo), seq: [0, 1, 2, 1, 0, 1, 2, 3], ms: 230 },
  turtle: { frames: frames4(turtle), seq: SEQ_STD, ms: 300 },
  jelly: { frames: frames4(jelly), seq: [0, 1, 2, 3, 3, 0, 0, 0], ms: 260 },
  seahorse: { frames: frames4(seahorse), seq: SEQ_STD, ms: 300 },
  shark: { frames: frames4(shark), seq: [0, 1, 2, 3, 0, 1, 2, 3], ms: 240 },
  whale: { frames: frames4(whale), seq: [0, 1, 2, 1, 0, 1, 2, 3], ms: 320 },
  puffer: {
    // half → full → full → half → deflated … : puffs up, holds, lets the air out
    frames: [puffer(1), puffer(2), puffer(0, 0), puffer(0, 1)],
    seq: [0, 1, 1, 0, 2, 3, 2, 3],
    ms: 340,
  },
  star: { frames: frames4(star), seq: SEQ_STD, ms: 280 },
  narwhal: { frames: frames4(narwhal), seq: SEQ_STD, ms: 220 },
};

export function spriteSize(def: SpriteDef): { w: number; h: number } {
  let w = 0;
  let h = 0;
  for (const f of def.frames) {
    h = Math.max(h, f.length);
    for (const r of f) w = Math.max(w, r.length);
  }
  return { w, h };
}

/**
 * Static art, palettes and sprite builders for PixelOcean. Everything here is browser-only at call time
 * (canvas factories) but side-effect free at import time, so it is safe to import from a client component.
 */

export const PX = 4;

export type OceanTheme = "dawn" | "day" | "sunset" | "night";

export type ThemeDef = {
  sky: string[]; // top -> horizon
  waves: string[]; // far -> near
  crest: [string, string]; // foam on far two layers / near two layers
  cloud: string;
  cloudShade: string;
  orb: { kind: "sun" | "moon"; core: string; rim: string; hi: string; glow: string; ray: string; rayDim: string };
  stars: number; // 0..1 density factor
  windows: string;
  ink: string; // gull outline
  beam: number; // lighthouse beam alpha in the sky
  seaLight: boolean; // beam projects a shimmering path onto the water
  night: boolean;
  dim: number; // 0..1 how far island colours are pushed toward navy
  fish: [string, string, string];
  dolphin: { body: string; belly: string; line: string };
  fade: string; // flash colour when switching theme
};

export const THEMES: Record<OceanTheme, ThemeDef> = {
  day: {
    sky: ["#DDF2F1", "#D3EFEE", "#C6EAEA", "#B9E4E5"],
    waves: ["#B9E4E5", "#85CED1", "#3FA3A8", "#1D5C63"],
    crest: ["#FFFFFF", "#B9E4E5"],
    cloud: "#FFFFFF",
    cloudShade: "#CBEBEA",
    orb: { kind: "sun", core: "#FFD166", rim: "#FF9F43", hi: "#FFF0B3", glow: "#FFE08A", ray: "#FFB84D", rayDim: "#FFD98A" },
    stars: 0,
    windows: "#85CED1",
    ink: "#0E2A33",
    beam: 0.1,
    seaLight: false,
    night: false,
    dim: 0,
    fish: ["#FF7A59", "#FFD166", "#EF476F"],
    dolphin: { body: "#1D5C63", belly: "#EEF9F8", line: "#0E2A33" },
    fade: "#FFFFFF",
  },
  sunset: {
    sky: ["#F4D2E6", "#FFD6C4", "#FFBE96", "#FF9B7A"],
    waves: ["#FFC1A3", "#F08F8A", "#B26B9C", "#5B4A86"],
    crest: ["#FFF1D6", "#FFC1A3"],
    cloud: "#FFE9DA",
    cloudShade: "#F4B6A6",
    orb: { kind: "sun", core: "#FFB04D", rim: "#FF7A59", hi: "#FFD9A0", glow: "#FFC48A", ray: "#FF9B5A", rayDim: "#FFC48A" },
    stars: 0,
    windows: "#FFD166",
    ink: "#0E2A33",
    beam: 0.3,
    seaLight: false,
    night: false,
    dim: 0,
    fish: ["#FFD166", "#FFF1D6", "#EF476F"],
    dolphin: { body: "#5B4A86", belly: "#FFF1D6", line: "#2A1F4A" },
    fade: "#FFE9DA",
  },
  dawn: {
    sky: ["#D5C6F0", "#E8CBE6", "#F8D3D3", "#FFE2BE"],
    waves: ["#F8DCD4", "#B9C9E3", "#7FA6CF", "#46709E"],
    crest: ["#FFFFFF", "#E6E9F5"],
    cloud: "#FFF3F3",
    cloudShade: "#E8CBE6",
    orb: { kind: "sun", core: "#FFE08A", rim: "#FFB070", hi: "#FFF6CF", glow: "#FFE9B5", ray: "#FFC58A", rayDim: "#FFE0B8" },
    stars: 0.2,
    windows: "#FFD166",
    ink: "#0E2A33",
    beam: 0.25,
    seaLight: false,
    night: false,
    dim: 0,
    fish: ["#FF7A59", "#FFD166", "#9B7EDE"],
    dolphin: { body: "#46709E", belly: "#FFFFFF", line: "#1F3550" },
    fade: "#FFF3F3",
  },
  night: {
    sky: ["#040A1C", "#08122E", "#0D1D45", "#142C5C"],
    waves: ["#1A3A6A", "#132E57", "#0D2245", "#081631"],
    crest: ["#5E8ACB", "#2F5A94"],
    cloud: "#22386C",
    cloudShade: "#182A55",
    orb: { kind: "moon", core: "#FFF4DE", rim: "#E6D7B0", hi: "#FFFFFF", glow: "#BFD4FF", ray: "#FFF4DE", rayDim: "#BFD4FF" },
    stars: 1,
    windows: "#FFD166",
    ink: "#DDF2F1",
    beam: 0.5,
    seaLight: true,
    night: true,
    dim: 0.4,
    fish: ["#F2906B", "#EBCB6A", "#7FC4F0"],
    dolphin: { body: "#6C95D6", belly: "#D8E6FA", line: "#0A1330" },
    fade: "#0A1330",
  },
};

export const themeForHour = (h: number): OceanTheme => (h >= 5 && h < 8 ? "dawn" : h >= 8 && h < 17 ? "day" : h >= 17 && h < 20 ? "sunset" : "night");

/* ── sprite maps ─────────────────────────────────────────────── */
export const PAL: Record<string, string> = {
  k: "#0E2A33",
  w: "#FFFFFF",
  e: "#EEF9F8",
  l: "#B9E4E5",
  t: "#1D5C63",
  o: "#FF7A59",
  y: "#FFD166",
  r: "#EF476F",
  g: "#5BC27A",
};

/* ── yacht ───────────────────────────────────────────────────── */
export const YW = 32;
export const YH = 28;
export const YWATER = 24; // sprite row that sits on the water surface
export const YMAST = 14;
const NAVY = "#0A1330";

/**
 * The yacht: ONE rigid sprite (never sheared, rotated or stretched). Two frames differ only by the
 * masthead pennant / stern flag flutter. `dim` (0..1) pushes the colours toward navy for night; the
 * cabin windows keep their own (bright) colour.
 */
export function buildYacht(flutter: 0 | 1, windows: string, dim: number): Cvs {
  const s = mk(YW, YH);
  const g = s.g;
  const C = (c: string) => (dim ? mix(c, NAVY, dim) : c);
  const ink = C("#0E2A33");
  const white = C("#FFFFFF");
  const off = C("#EEF9F8");
  const shade = C("#B9E4E5");
  const shade2 = C("#8FC9CC");
  const teal = C("#1D5C63");
  const tealDk = C("#154A50");
  const orange = C("#FF7A59");
  const teak = C("#B07A4F");
  const teakDk = C("#8A5A3C");
  const stay = C("#4E7E87");
  const occ = new Uint8Array(YW * YH);
  const put = (x: number, y: number, c: string, w = 1) => {
    for (let i = 0; i < w; i++) {
      if (x + i < 0 || x + i >= YW || y < 0 || y >= YH) continue;
      occ[y * YW + x + i] = 1;
      g.fillStyle = c;
      g.fillRect(x + i, y, 1, 1);
    }
  };
  /** Bresenham line that only fills pixels nothing else has claimed (rigging sits behind the sails). */
  const line = (x0: number, y0: number, x1: number, y1: number, c: string) => {
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      if (!occ[y0 * YW + x0]) put(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  };
  const M = YMAST;

  // mainsail (left of the mast): rounded leech, panel seams, shaded lower panel, little emblem
  const lxAt = (y: number) => {
    const t = (y - 3) / 13;
    return M - 1 - Math.round(9.5 * t + 1.4 * Math.sin(t * Math.PI));
  };
  for (let y = 3; y <= 16; y++) {
    const lx = lxAt(y);
    for (let x = lx; x <= M - 1; x++) {
      let c = white;
      if (x === lx) c = shade2;
      else if (x === M - 1) c = off;
      else if (y >= 12 && x < lx + 4 && (x + y) % 2 === 0) c = shade;
      put(x, y, c);
    }
  }
  for (const sy of [6, 10, 14]) {
    for (let x = 0; x <= M - 2; x++) {
      const yy = sy + (x < 8 ? 1 : 0);
      if (yy > 16 || x <= lxAt(yy)) continue;
      put(x, yy, shade);
    }
  }
  put(9, 8, orange, 2);
  put(9, 9, orange, 2);

  // jib (right of the mast): head (15,4), tack (28,16), clew (17,13); luff doubles as the forestay
  for (let y = 4; y <= 16; y++) {
    const right = 15 + Math.floor(((y - 4) * 13) / 12);
    const left = y <= 13 ? 15 + Math.round(((y - 4) * 2) / 9) : 17 + Math.round(((y - 13) * 11) / 3);
    for (let x = left; x < right; x++) put(x, y, x === left ? shade2 : y === 10 && x < right - 1 ? shade : off);
    put(right, y, ink);
  }
  put(28, 17, ink);
  put(29, 18, ink);

  // boom, mast (+ spreader), masthead
  put(3, 17, ink, M - 2);
  for (let y = 1; y <= 17; y++) put(M, y, ink);
  put(M - 1, 8, ink);
  put(M + 1, 8, ink);
  put(M, 0, C("#FFD166"));
  // pennant: two flutter frames
  const pen = C("#FF7A59");
  if (flutter === 0) {
    put(M + 1, 1, pen, 4);
    put(M + 1, 2, pen, 2);
  } else {
    put(M + 1, 1, pen, 2);
    put(M + 1, 2, pen, 4);
  }
  // backstay (only where the sail doesn't cover it)
  line(M, 1, 2, 17, stay);

  // stern flag on a short staff
  for (let y = 12; y <= 17; y++) put(2, y, ink);
  if (flutter === 0) {
    put(3, 12, orange, 3);
    put(3, 13, orange, 2);
  } else {
    put(3, 12, orange, 2);
    put(3, 13, orange, 3);
  }

  // cabin (coach roof, three windows) — drawn over the jib's foot
  put(16, 14, ink, 8);
  for (let y = 15; y <= 16; y++) {
    put(15, y, ink);
    for (let i = 0; i < 8; i++) put(16 + i, y, i % 3 === 2 ? white : windows);
    put(24, y, ink);
  }
  put(15, 17, ink);
  put(16, 17, shade, 8);
  put(24, 17, ink);

  // hull: widest at the sheer, bow rakes forward to the right
  const L = [2, 1, 1, 2, 3, 4, 5, 6, 8, 10];
  const R = [29, 30, 30, 29, 27, 25, 22, 20, 18, 16];
  for (let r = 0; r < 10; r++) {
    const y = 18 + r;
    const l = L[r];
    const rr = R[r];
    let fill = white;
    if (r === 0) fill = teak;
    else if (r === 3) fill = orange; // stripe
    else if (r === 4) fill = shade;
    else if (r >= 5) fill = r % 2 === 1 ? teal : tealDk;
    for (let x = l; x <= rr; x++) put(x, y, fill);
    put(l, y, ink);
    put(rr, y, ink);
    if (r === 0) {
      put(l + 1, y, ink);
      put(rr - 1, y, teakDk);
    }
    if (r === 9) for (let x = l; x <= rr; x++) put(x, y, ink);
  }
  // hull highlights + portholes
  put(3, 19, off, 26);
  for (const px of [5, 9, 13, 17, 21, 25]) put(px, 20, windows, 2);
  // bow pulpit
  put(29, 17, ink);
  put(30, 17, ink);
  return s;
}

/** Soft, rippled reflection of the yacht (blitted under the hull at low alpha, never rotated). */
export function buildYachtReflection(src: Cvs, rows = 9): Cvs {
  const s = mk(YW + 2, rows);
  const g = s.g;
  const wob = [0, 1, 0, -1, 0, 1, 0, -1, 0];
  for (let j = 0; j < rows; j++) {
    g.globalAlpha = 0.38 * (1 - j / (rows + 1));
    g.drawImage(src.c, 0, YWATER - j, YW, 1, 1 + wob[j % wob.length], j, YW, 1);
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = "destination-out";
  for (let j = 2; j < rows; j++) for (let x = 0; x < YW + 2; x += 2) if (((x >> 1) + j * 2) % 3 === 0) g.fillRect(x, j, 2, 1);
  g.globalCompositeOperation = "source-over";
  return s;
}

export const WAKE_L = 40;
export const WAKE_BOW = 8;
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x: number, y: number) => (BAYER4[((y & 3) << 2) | (x & 3)] + 0.5) / 16;

/** Foam wake: trail[frame] is WAKE_L x 5, its right edge sits at the stern; bow[frame] is the bow wave. */
export function buildWake(foam: string): { trail: Cvs[]; bow: Cvs[] } {
  const trail = [0, 1].map((f) => {
    const s = mk(WAKE_L, 5);
    s.g.fillStyle = foam;
    for (let x = 0; x < WAKE_L; x++) {
      const near = x / (WAKE_L - 1); // 1 at the stern
      for (let y = 0; y < 5; y++) {
        // wake widens (more rows) and thins out with distance
        const reach = near * 1.15 - y * 0.2 + (y === 4 ? 0 : 0.06);
        if (reach <= 0) continue;
        const th = bayer(x + f * 2, y + f);
        if (reach < th * 1.05) continue;
        s.g.globalAlpha = clamp(0.35 + reach * 0.7, 0.3, 0.95) * (y === 0 ? 1 : 0.8);
        s.g.fillRect(x, y, 1, 1);
      }
    }
    s.g.globalAlpha = 1;
    return s;
  });
  const bow = [0, 1].map((f) => {
    const s = mk(WAKE_BOW, 4);
    s.g.fillStyle = foam;
    const px = [[1, 2], [2, 1], [3, 1], [4, 2], [5, 2], [3, 2], [2, 3], [5, 3], [6, 3]];
    for (const [x, y] of px) {
      if (f && (x + y) % 3 === 0) continue;
      s.g.globalAlpha = y === 1 ? 0.95 : 0.7;
      s.g.fillRect(x, y, 1, 1);
    }
    s.g.globalAlpha = 1;
    return s;
  });
  return { trail, bow };
}

/* ── island ──────────────────────────────────────────────────── */
export const ISLE_R = 26;
export const ISLE_H = 13;
export const LH_H = 22;
/** Island dome height (px) at horizontal offset `dx` from its centre. */
export const isleH = (dx: number) => Math.round(ISLE_H * Math.sqrt(Math.max(0, 1 - (dx / ISLE_R) ** 2)));

function drawRock(g: CanvasRenderingContext2D, x: number, yb: number, w: number, h: number, sh: (c: string) => string) {
  for (let r = 0; r < h; r++) {
    const y = yb - h + 1 + r;
    const inset = r === 0 ? 1 : 0;
    for (let i = inset; i < w - inset; i++) {
      let c = "#7C8E9B";
      if (r === 0) c = "#A9B9C4";
      else if (r === h - 1) c = "#4F5F6A";
      else if (i === 0) c = "#5F707C";
      else if (i >= w - 2 && r < h - 1) c = "#93A5B0";
      g.fillStyle = sh(c);
      g.fillRect(x + i, y, 1, 1);
    }
  }
}

/** The lighthouse: striped tower, gallery with rail, lamp room, domed roof. (cx, top) = centre column / top row.
 *  Returns the lamp centre. The lamp glass keeps its bright colour at night. */
export function paintLighthouse(g: CanvasRenderingContext2D, cx: number, top: number, sh: (c: string) => string) {
  const px = (x: number, y: number, c: string, w = 1, h = 1) => {
    g.fillStyle = c;
    g.fillRect(x, top + y, w, h);
  };
  const ink = sh("#0E2A33");
  const red = sh("#EF476F");
  const redDk = sh("#C23458");
  const redHi = sh("#FF7A59");
  const white = sh("#FFFFFF");
  const whiteDk = sh("#B9E4E5");
  // finial + roof
  px(cx, 0, "#FFD166");
  px(cx, 1, ink);
  px(cx - 1, 2, ink);
  px(cx, 2, red);
  px(cx + 1, 2, ink);
  px(cx - 2, 3, ink);
  px(cx - 1, 3, red, 3);
  px(cx + 2, 3, ink);
  px(cx, 3, redHi);
  px(cx - 3, 4, ink);
  px(cx - 2, 4, redDk, 2);
  px(cx, 4, red);
  px(cx + 1, 4, redHi, 2);
  px(cx + 3, 4, ink);
  // lamp room (glass stays bright)
  for (let y = 5; y <= 7; y++) {
    px(cx - 3, y, ink);
    px(cx + 3, y, ink);
    px(cx - 2, y, "#FFD166", 5);
  }
  px(cx - 1, 6, "#FFF6D0", 3);
  px(cx, 5, "#FFF6D0");
  px(cx, 7, "#FFF6D0");
  // gallery: rail line, posts, floor
  px(cx - 5, 8, ink, 11);
  for (let i = -5; i <= 5; i += 2) px(cx + i, 9, ink);
  px(cx - 5, 10, ink, 11);
  // tower (stripes, shaded left edge, small window)
  for (let y = 11; y <= 19; y++) {
    const hw = y <= 15 ? 3 : 4;
    const red_ = y >= 13 && y <= 15 ? true : y >= 18;
    px(cx - hw, y, ink);
    px(cx + hw, y, ink);
    for (let x = -hw + 1; x <= hw - 1; x++) {
      const left = x === -hw + 1;
      px(cx + x, y, red_ ? (left ? redDk : x === hw - 1 ? redHi : red) : left ? whiteDk : white);
    }
  }
  px(cx, 11, sh("#3A6F78"), 1, 2);
  px(cx, 16, sh("#3A6F78"), 1, 2);
  // door
  px(cx - 1, 19, sh("#B07A4F"), 3);
  px(cx - 1, 20, sh("#B07A4F"), 3);
  px(cx + 1, 20, "#FFD166");
  // plinth
  px(cx - 5, 20, whiteDk, 2);
  px(cx + 4, 20, whiteDk, 2);
  px(cx - 5, 21, ink, 11);
  px(cx - 5, 20, ink);
  px(cx + 5, 20, ink);
  return { x: cx, y: top + 6 };
}

/**
 * Island: dome of layered sand (light top, mid, dithered wet edge), grass cap with tufts, rocks, two palms
 * and the lighthouse. Painted once into the static background. Returns the lamp position.
 */
export function paintIsland(g: CanvasRenderingContext2D, ix: number, base: number, sh: (c: string) => string) {
  const R = ISLE_R;
  const sandHi = sh("#FBEBC4");
  const sand = sh("#F2D9A8");
  const sandMid = sh("#E5C48C");
  const wet = sh("#C9A26A");
  const wetDk = sh("#A88150");
  const grassDk = sh("#2F8A4F");
  const grass = sh("#5BC27A");
  const grassHi = sh("#7AD38F");
  for (let dx = -R; dx <= R; dx++) {
    const h = isleH(dx);
    if (h <= 0) continue;
    const top = base - h;
    const x = ix + dx;
    const grassRows = h >= 8 ? 3 : h >= 4 ? 2 : 0;
    for (let y = top; y < base; y++) {
      const dy = y - top; // depth below the crest
      const fromBase = base - 1 - y; // 0 at the lowest row
      let c: string;
      if (fromBase <= 1) c = wetDk;
      else if (fromBase === 2) c = (dx + y) % 2 === 0 ? wetDk : wet;
      else if (fromBase === 3) c = wet;
      else if (fromBase === 4) c = (dx + y) % 2 === 0 ? wet : sandMid;
      else if (dy < grassRows) c = dy === 0 ? grassHi : grass;
      else if (dy === grassRows && h >= 4) c = (dx & 1) === 0 ? grassDk : grass;
      else if (dy <= grassRows + 2) c = dx > R * 0.35 && dy === grassRows + 1 ? sandHi : sand;
      else c = (dx + y) % 2 === 0 || dy > grassRows + 4 ? sandMid : sand;
      g.fillStyle = c;
      g.fillRect(x, y, 1, 1);
    }
  }
  // grass tufts on the crest
  for (const dx of [-24, -20, -11, -9, 1, 3, 18, 21]) {
    const h = isleH(dx);
    if (h < 4) continue;
    const x = ix + dx;
    const y = base - h;
    g.fillStyle = grassHi;
    g.fillRect(x, y - 2, 1, 2);
    g.fillStyle = grass;
    g.fillRect(x - 1, y - 1, 1, 1);
    g.fillRect(x + 1, y - 1, 1, 1);
  }
  // rocks (one sits at the water's edge)
  drawRock(g, ix - 23, base - isleH(-23) + 2, 5, 4, sh);
  drawRock(g, ix + 19, base - isleH(19) + 2, 6, 4, sh);
  drawRock(g, ix + 2, base - isleH(2) + 2, 3, 2, sh);
  drawRock(g, ix - 12, base - isleH(-12) + 2, 3, 3, sh);
  // palms: a tall one leaning out over the water and a shorter one leaning the other way
  drawPalm(g, ix - 16, base - isleH(-16) + 1, 17, -1, PALM_TALL, sh);
  drawPalm(g, ix - 4, base - isleH(-4) + 1, 11, 1, PALM_SHORT, sh);
  // lighthouse on the right shoulder
  const cx = ix + 11;
  // the tower is tinted only half as much as the ground at night; the lamp glass stays bright
  return paintLighthouse(g, cx, base - isleH(11) - LH_H + 2, (c) => mix(c, sh(c), 0.5));
}

export const CLOUD = ["..wwww....", ".wwwwwww..", "wwwwwwwwww", ".wwwwwwww."];

export const GULL = [
  ["k.....k", ".k...k.", "..kwk.."],
  ["..kwk..", ".k...k.", "k.....k"],
];

// Small fish, facing right ('b' body, 't' tail, 'e' eye). Two tail frames each.
export const FISH_SMALL = [
  ["t.bb..", "tbbbbe", "t.bb.."],
  ["..bb..", "tbbbbe", "tt.bb."],
];
export const FISH_MED = [
  ["t..bbb..", "ttbbbbbe", "t.bbbbb."],
  ["...bbb..", "t.bbbbbe", "tt.bbbb."],
];

// 3x5 pixel glyphs for the speech bubble.
export const GLYPH: Record<string, string[]> = {
  T: ["###", ".#.", ".#.", ".#.", ".#."],
  O: ["###", "#.#", "#.#", "#.#", "###"],
  "!": ["#", "#", "#", ".", "#"],
};

/* ── helpers ─────────────────────────────────────────────────── */
export type Cvs = { c: HTMLCanvasElement; g: CanvasRenderingContext2D };
export const mk = (w: number, h: number): Cvs => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  return { c, g };
};

/** Paint an ASCII map ('.' = transparent) merging horizontal runs. */
export const paint = (g: CanvasRenderingContext2D, rows: string[], pal: Record<string, string>, ox = 0, oy = 0) => {
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let run = 1;
      while (row[x + run] === ch) run++;
      if (ch !== "." && pal[ch]) {
        g.fillStyle = pal[ch];
        g.fillRect(ox + x, oy + y, run, 1);
      }
      x += run;
    }
  });
};

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

const hex = (c: string) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
/** Mix colour `a` toward `b` by `f` (0..1). Both "#RRGGBB". */
export const mix = (a: string, b: string, f: number) => {
  const A = hex(a);
  const B = hex(b);
  const m = (i: number) => Math.round(A[i] + (B[i] - A[i]) * f);
  return `#${[m(0), m(1), m(2)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
};

/** Cheap integer hash -> 0..1023, used for shimmer so we never call Math.random per frame. */
export const hash = (n: number) => {
  let h = Math.imul(n | 0, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return h & 1023;
};

/* ── palm tree ───────────────────────────────────────────────── */
type Frond = { dir: number; len: number; a: number; b: number };

/** Curved trunk (`lean` = -1 left, +1 right) topped with feathery drooping fronds. (bx, by) = base pixel. */
export function drawPalm(g: CanvasRenderingContext2D, bx: number, by: number, h: number, lean: number, fronds: Frond[], sh: (c: string) => string) {
  const bend = Math.max(2, Math.round(h * 0.28));
  const tx = (i: number) => bx + Math.round(lean * bend * (i / h) ** 2);
  const trunkDk = sh("#7A4D31");
  const trunk = sh("#B07A4F");
  const trunkHi = sh("#CE9A68");
  const ring = sh("#6B4228");
  // trunk: two px wide (shaded left, lit right) for the lower half, one px above, ring bands every third row
  for (let i = 0; i <= h; i++) {
    const x = tx(i);
    const y = by - i;
    const band = i % 3 === 2;
    if (i < h * 0.5) {
      g.fillStyle = band ? ring : trunkDk;
      g.fillRect(x, y, 1, 1);
      g.fillStyle = band ? trunkDk : trunkHi;
      g.fillRect(x + 1, y, 1, 1);
    } else {
      g.fillStyle = band ? ring : trunk;
      g.fillRect(x, y, 1, 1);
      if (i < h * 0.7 && !band) {
        g.fillStyle = trunkHi;
        g.fillRect(x + 1, y, 1, 1);
      }
    }
  }
  g.fillStyle = ring; // root flare
  g.fillRect(tx(0) - 1, by, 1, 1);
  g.fillRect(tx(0) + 2, by, 1, 1);
  const cx = tx(h);
  const cy = by - h;
  const dark = sh("#2F8A4F");
  const mid = sh("#3E9E5E");
  const light = sh("#5BC27A");
  const lighter = sh("#7AD38F");
  for (const f of fronds) {
    for (let j = 1; j <= f.len; j++) {
      const x = cx + f.dir * j;
      const y = cy + Math.round(-f.a * j + f.b * j * j);
      g.fillStyle = j <= 1 ? mid : j === f.len ? lighter : j % 2 === 0 ? lighter : light;
      g.fillRect(x, y, 1, 1);
      g.fillStyle = dark; // shadowed underside
      g.fillRect(x, y + 1, 1, 1);
      if (j >= 2 && j < f.len && j % 2 === 0) {
        g.fillStyle = mid; // drooping leaflet
        g.fillRect(x, y + 2, 1, 1);
      }
    }
  }
  // crown + coconuts
  g.fillStyle = dark;
  g.fillRect(cx - 1, cy, 3, 1);
  g.fillStyle = light;
  g.fillRect(cx, cy - 1, 1, 1);
  g.fillRect(cx, cy - 2, 1, 1);
  g.fillStyle = lighter;
  g.fillRect(cx, cy - 3, 1, 1);
  g.fillStyle = ring;
  g.fillRect(cx - 1, cy + 1, 1, 1);
  g.fillRect(cx + 1, cy + 1, 1, 1);
  g.fillRect(cx, cy + 2, 1, 1);
  g.fillStyle = trunkHi;
  g.fillRect(cx + 1, cy + 1, 1, 1);
}

export const PALM_TALL: Frond[] = [
  { dir: 1, len: 8, a: 1.1, b: 0.2 },
  { dir: -1, len: 8, a: 1.0, b: 0.22 },
  { dir: 1, len: 5, a: 0.3, b: 0.32 },
  { dir: -1, len: 5, a: 0.35, b: 0.34 },
  { dir: 1, len: 4, a: 1.8, b: 0.45 },
  { dir: -1, len: 4, a: 1.7, b: 0.45 },
];
export const PALM_SHORT: Frond[] = [
  { dir: 1, len: 6, a: 0.9, b: 0.22 },
  { dir: -1, len: 7, a: 1.0, b: 0.24 },
  { dir: 1, len: 4, a: 0.2, b: 0.34 },
  { dir: -1, len: 4, a: 0.25, b: 0.34 },
  { dir: 1, len: 3, a: 1.7, b: 0.5 },
];

/* ── sun rays / glow ─────────────────────────────────────────── */
/** Soft glow rings (dithered, translucent) around (cx, cy) from radius r0 to r1. */
export function paintGlow(g: CanvasRenderingContext2D, cx: number, cy: number, r0: number, r1: number, color: string, peak: number) {
  g.fillStyle = color;
  const R = Math.ceil(r1);
  for (let dy = -R; dy <= R; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d <= r0 || d > r1) continue;
      const k = 1 - (d - r0) / (r1 - r0); // 1 at the disc, 0 at the outer edge
      const band = Math.floor((1 - k) * 4); // 0..3
      if (band >= 2 && (dx + dy) % 2 !== 0) continue; // dither the outer bands
      g.globalAlpha = peak * (0.35 + 0.65 * k);
      g.fillRect(cx + dx, cy + dy, 1, 1);
    }
  }
  g.globalAlpha = 1;
}

/**
 * Rotating pixel rays. `frames` snapshots are each rotated a little further; because the ray set is
 * 16-fold with alternating long/short rays, one 45 degree sweep loops seamlessly.
 */
export function buildRayFrames(r: number, reach: number, long: string, short: string, frames = 6): Cvs[] {
  const size = reach * 2 + 3;
  const mid = reach + 1;
  const out: Cvs[] = [];
  for (let f = 0; f < frames; f++) {
    const s = mk(size, size);
    const phase = (f / frames) * ((Math.PI * 2) / 8);
    for (let i = 0; i < 16; i++) {
      const isLong = i % 2 === 0;
      const a = (i / 16) * Math.PI * 2 + phase;
      const start = r + 3;
      const end = isLong ? reach : start + Math.max(2, Math.round((reach - start) * 0.45));
      s.g.fillStyle = isLong ? long : short;
      for (let d = start; d <= end; d += 1) {
        // dotted: skip every third pixel on long rays so they read as pixel beams, not lines
        if (isLong && (d - start) % 3 === 2) continue;
        s.g.fillRect(Math.round(mid + Math.cos(a) * d), Math.round(mid + Math.sin(a) * d), 1, 1);
      }
    }
    out.push(s);
  }
  return out;
}

/* ── rotated, mirrored sprite frames for leaping dolphins ────── */
export const ROT_N = 13;
export const ROT_MAX = Math.PI / 3;

/** frames[dirIndex][k]: sprite pre-rotated to ROT_N tilt steps in [-60deg, +60deg]; dirIndex 0 = right, 1 = left. */
export function buildRotFrames(src: Cvs): Cvs[][] {
  const w = src.c.width;
  const h = src.c.height;
  const size = Math.ceil(Math.hypot(w, h)) + 2;
  return [1, -1].map((dir) =>
    Array.from({ length: ROT_N }, (_, k) => {
      const s = mk(size, size);
      const ang = (k / (ROT_N - 1) - 0.5) * 2 * ROT_MAX;
      s.g.translate(size / 2, size / 2);
      s.g.scale(dir, 1);
      s.g.rotate(ang);
      s.g.drawImage(src.c, -w / 2, -h / 2);
      return s;
    }),
  );
}
export const rotIndex = (ang: number) => clamp(Math.round((ang / (2 * ROT_MAX) + 0.5) * (ROT_N - 1)), 0, ROT_N - 1);

/* ── fish ────────────────────────────────────────────────────── */
export type FishSprites = Cvs[][][][]; // [size 0|1][colour][dir 0|1][frame 0|1]

export function buildFish(colors: string[], eye: string): FishSprites {
  return [FISH_SMALL, FISH_MED].map((frames) =>
    colors.map((col) => {
      const pal = { b: col, t: mix(col, "#000000", 0.28), e: eye };
      return [0, 1].map((dir) =>
        frames.map((rows) => {
          const w = rows[0].length;
          const s = mk(w, rows.length);
          if (dir === 1) {
            s.g.translate(w, 0);
            s.g.scale(-1, 1);
          }
          paint(s.g, rows, pal);
          return s;
        }),
      );
    }),
  );
}

/* ── distant dolphins ────────────────────────────────────────── */
export const DW = 20;
export const DH = 13;

/** One dolphin facing right (tail left): spindle body, swept dorsal fin, flukes, flipper, beak. Outline is derived
 *  from the silhouette so the shape reads cleanly at any tilt. `body/belly/line` are already hazed by the caller. */
export function buildDolphin(body: string, belly: string, line: string): Cvs {
  const s = mk(DW, DH);
  const cy = 6;
  const m: number[][] = Array.from({ length: DH }, () => new Array<number>(DW).fill(0)); // 1 body, 2 belly, 3 highlight
  const set = (x: number, y: number, v: number) => {
    if (x >= 0 && x < DW && y >= 0 && y < DH) m[y][x] = v;
  };
  // half-thickness per column: thin tail stock, full body, rounded melon, slim beak
  const HALF = [0, 0, 0.5, 0.6, 0.9, 1.3, 1.7, 2.0, 2.3, 2.5, 2.6, 2.6, 2.5, 2.4, 2.2, 1.7, 1.1, 0.7, 0.5, 0.5];
  for (let x = 2; x < DW; x++) {
    const h = HALF[x];
    const top = cy - Math.round(h * 0.85);
    const bot = cy + Math.round(h);
    for (let y = top; y <= bot; y++) set(x, y, y > cy + h * 0.3 ? 2 : y === top + 1 && x > 6 && x < 14 ? 3 : 1);
  }
  // crescent flukes, swept-back dorsal fin, slim pectoral flipper
  for (const [dx, dy] of [[2, 0], [2, -1], [1, -2], [0, -3], [1, -3], [2, 1], [1, 2], [0, 3], [1, 3]]) set(dx, cy + dy, 1);
  for (const [dx, dy] of [[9, -3], [10, -3], [11, -3], [9, -4], [10, -4], [8, -5], [9, -5]]) set(dx, cy + dy, 1);
  for (const [dx, dy] of [[11, 4], [11, 5], [10, 5], [10, 6]]) set(dx, cy + dy, 1);
  const col = ["", body, belly, mix(body, "#FFFFFF", 0.25)];
  for (let y = 0; y < DH; y++) {
    for (let x = 0; x < DW; x++) {
      if (m[y][x]) {
        s.g.fillStyle = col[m[y][x]];
        s.g.fillRect(x, y, 1, 1);
        continue;
      }
      if ((y > 0 && m[y - 1][x]) || (y < DH - 1 && m[y + 1][x]) || (x > 0 && m[y][x - 1]) || (x < DW - 1 && m[y][x + 1])) {
        s.g.fillStyle = line;
        s.g.fillRect(x, y, 1, 1);
      }
    }
  }
  s.g.fillStyle = line; // eye
  s.g.fillRect(DW - 5, cy - 1, 1, 1);
  return s;
}

/* ── lighthouse light: cached sprites ────────────────────────── */
export const BEAM_LEVELS = 8;
const BEAM_A = [0.16, 0.3, 0.46, 0.66];

/** Sky beam cones, `[dir 0 = right | 1 = left][level]`; level L is (L+1)/BEAM_LEVELS of the full length `lmax`.
 *  Intensity falls off along the length and across the width in four stepped alpha bands, ordered-dithered at the
 *  band edges (pixel-art soft falloff). `k` scales the alpha (theme brightness). Row `cy` is the beam axis. */
export function buildBeamCones(lmax: number, k: number): { cones: Cvs[][]; cy: number } {
  const hwAt = (x: number) => 1.4 + x * 0.1;
  const cy = Math.ceil(hwAt(lmax)) + 1;
  const h = cy * 2 + 1;
  const out: Cvs[][] = [0, 1].map(() => []);
  for (let lv = 0; lv < BEAM_LEVELS; lv++) {
    const len = Math.max(4, Math.round((lmax * (lv + 1)) / BEAM_LEVELS));
    const r = mk(len, h);
    for (let x = 0; x < len; x++) {
      const hw = hwAt(x);
      const fl = (1 - x / len) ** 0.85;
      for (let dy = -cy; dy <= cy; dy++) {
        const rr = Math.abs(dy) / hw;
        if (rr > 1) continue;
        const v = fl * (1 - rr ** 1.5);
        const sc = v * 4;
        let b = Math.floor(sc);
        if (sc - b > bayer(x, dy + cy)) b++;
        if (b <= 0) continue;
        b = Math.min(b, 4);
        r.g.globalAlpha = Math.min(1, BEAM_A[b - 1] * k);
        r.g.fillStyle = b >= 3 ? "#FFF3C4" : "#FFE69A";
        r.g.fillRect(x, dy + cy, 1, 1);
      }
    }
    r.g.globalAlpha = 1;
    const f = mk(len, h);
    f.g.translate(len, 0);
    f.g.scale(-1, 1);
    f.g.drawImage(r.c, 0, 0);
    out[0].push(r);
    out[1].push(f);
  }
  return { cones: out, cy };
}

/** Half-width (px) of the lit path on the water at `d` rows below the horizon. */
export const seaHalf = (d: number) => 2.2 + d * 0.2;
export const SEA_FRAMES = 3;

/** Strips of the lit path: one per shimmer frame, `depth` rows tall, centred on column (width >> 1). A faint dithered
 *  body, bands of brighter dashes toward the centre and sparse bright glints. The caller shears it along the beam. */
export function buildSeaStrips(depth: number): Cvs[] {
  const hwMax = Math.ceil(seaHalf(depth)) + 1;
  const w = hwMax * 2 + 1;
  return Array.from({ length: SEA_FRAMES }, (_, f) => {
    const s = mk(w, Math.max(1, depth));
    const g = s.g;
    for (let d = 0; d < depth; d++) {
      const hw = seaHalf(d);
      for (let dx = -hwMax; dx <= hwMax; dx++) {
        const r = Math.abs(dx) / hw;
        if (r > 1) continue;
        const core = 1 - r ** 1.4;
        const u = hash(((dx + 64) >> 1) * 31 + d * 131 + f * 977) / 1023;
        const x = hwMax + dx;
        if ((dx + d) % 2 === 0 && r < 0.85) {
          g.globalAlpha = 0.16;
          g.fillStyle = "#FFF1B8";
          g.fillRect(x, d, 1, 1);
        }
        if (u < 0.22 + 0.6 * core) {
          g.globalAlpha = core > 0.66 ? 0.7 : core > 0.33 ? 0.45 : 0.24;
          g.fillStyle = "#FFF1B8";
          g.fillRect(x, d, 1, 1);
          if (u < 0.06 + 0.22 * core) {
            g.globalAlpha = 0.95;
            g.fillStyle = "#FFFBE6";
            g.fillRect(x, d, u < 0.03 ? 2 : 1, 1);
          }
        }
      }
    }
    g.globalAlpha = 1;
    return s;
  });
}

/** Pulsing halo frames around the lamp (increasing radius), stepped dithered rings. */
export function buildHalos(): Cvs[] {
  return [7, 9, 11, 13].map((r) => {
    const s = mk(r * 2 + 3, r * 2 + 3);
    paintGlow(s.g, r + 1, r + 1, 1, r + 1, "#FFE9A0", 0.62);
    return s;
  });
}

/** Four-point lens flare for when the beam points at the viewer. */
export function buildFlare(): Cvs {
  const s = mk(13, 13);
  const g = s.g;
  const a = (d: number) => (d <= 1 ? 1 : d <= 3 ? 0.7 : d <= 5 ? 0.4 : 0.2);
  g.fillStyle = "#FFF6D0";
  for (let d = -6; d <= 6; d++) {
    g.globalAlpha = a(Math.abs(d));
    g.fillRect(6 + d, 6, 1, 1);
    if (Math.abs(d) <= 4) g.fillRect(6, 6 + d, 1, 1);
  }
  g.globalAlpha = 0.35;
  for (const [dx, dy] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) g.fillRect(6 + dx, 6 + dy, 1, 1);
  g.globalAlpha = 1;
  return s;
}

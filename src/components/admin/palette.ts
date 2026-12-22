import { AVATARS } from "@/config/avatars";

export const MAX_PLAYERS = 16;
export const MAX_NAME = 14;

/** Palette from docs/design.md (the colours that read well as a character accent), with friendly names. */
const DESIGN_SWATCHES: readonly (readonly [string, string])[] = [
  ["#85CED1", "Aqua"],
  ["#3FA3A8", "Deep aqua"],
  ["#1D5C63", "Lagoon"],
  ["#FF7A59", "Coral"],
  ["#FFD166", "Sun"],
  ["#EF476F", "Berry"],
  ["#5BC27A", "Kelp"],
  ["#9B7EDE", "Orchid"],
  ["#4D8DE8", "Sky"],
  ["#B565C9", "Grape"],
];

export type Swatch = { color: string; name: string };

const up = (c: string) => c.toUpperCase();

/** Design palette first, then any character default colours not already covered (read from AVATARS). */
export const SWATCHES: readonly Swatch[] = (() => {
  const out: Swatch[] = DESIGN_SWATCHES.map(([color, name]) => ({ color, name }));
  for (const a of AVATARS) {
    if (!out.some((s) => up(s.color) === up(a.defaultColor))) out.push({ color: a.defaultColor, name: `${a.name} colour` });
  }
  return out;
})();

export function sameColor(a: string, b: string): boolean {
  return up(a) === up(b);
}

export function colorName(color: string): string {
  return SWATCHES.find((s) => sameColor(s.color, color))?.name ?? "Custom colour";
}

/** Readable tick colour on top of a swatch. */
export function tickOn(color: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (!m) return "#0E2A33";
  const n = parseInt(m[1], 16);
  const l = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return l < 0.45 ? "#FFFFFF" : "#0E2A33";
}

export type NameCheck = { ok: true; name: string } | { ok: false; error: string };

/** Trim, require non-empty, and block (case-insensitive) duplicates of other players. */
export function checkName(raw: string, others: readonly { name: string }[]): NameCheck {
  const name = raw.trim().slice(0, MAX_NAME);
  if (!name) return { ok: false, error: "Enter a name." };
  if (others.some((p) => p.name.trim().toLowerCase() === name.toLowerCase())) return { ok: false, error: `Someone is already called ${name}.` };
  return { ok: true, name };
}

/**
 * Roving-focus keys for a group of buttons: arrows move focus (2D, using the rendered columns), Home/End jump.
 * Selecting stays on Enter/Space (the button's own click) so arrowing never writes to the store or the sync API.
 */
export function onGroupKeyDown(e: React.KeyboardEvent<HTMLElement>, selector: string) {
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(selector));
  const i = items.indexOf(document.activeElement as HTMLElement);
  if (i < 0 || items.length === 0) return;
  const top = items[0].offsetTop;
  const cols = Math.max(1, items.filter((el) => el.offsetTop === top).length);
  let n = i;
  switch (e.key) {
    case "ArrowRight":
      n = (i + 1) % items.length;
      break;
    case "ArrowLeft":
      n = (i - 1 + items.length) % items.length;
      break;
    case "ArrowDown":
      n = i + cols < items.length ? i + cols : i;
      break;
    case "ArrowUp":
      n = i - cols >= 0 ? i - cols : i;
      break;
    case "Home":
      n = 0;
      break;
    case "End":
      n = items.length - 1;
      break;
    default:
      return;
  }
  e.preventDefault();
  items[n]?.focus();
}

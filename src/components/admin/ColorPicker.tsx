"use client";

import { SWATCHES, colorName, onGroupKeyDown, sameColor, tickOn, type Swatch } from "./palette";

/** Row of palette swatches. A player's existing colour that is not in the palette is kept as an extra swatch. */
export function ColorPicker({ value, onChange, label = "Colour" }: { value: string; onChange: (c: string) => void; label?: string }) {
  const known = SWATCHES.some((s) => sameColor(s.color, value));
  const list: readonly Swatch[] = known ? SWATCHES : [{ color: value, name: "Current colour" }, ...SWATCHES];
  const stopIdx = Math.max(0, list.findIndex((s) => sameColor(s.color, value)));
  return (
    <div role="group" aria-label={label} onKeyDown={(e) => onGroupKeyDown(e, "[data-swatch]")} className="flex flex-wrap gap-2.5 p-1">
      {list.map((s, i) => {
        const on = sameColor(s.color, value);
        return (
          <button
            key={s.color}
            type="button"
            data-swatch
            aria-pressed={on}
            aria-label={s.name}
            title={s.name}
            tabIndex={i === stopIdx ? 0 : -1}
            onClick={() => onChange(s.color)}
            className="px-ring relative flex h-9 w-9 cursor-pointer items-center justify-center border-[3px] border-abyss hover:brightness-105"
            style={{
              background: s.color,
              boxShadow: on ? "0 0 0 3px #FFFFFF, 0 0 0 6px #0E2A33" : undefined,
            }}
          >
            {on && (
              <svg aria-hidden width="14" height="12" viewBox="0 0 8 7" shapeRendering="crispEdges">
                <path fill={tickOn(s.color)} d="M0 3h2v1H0zM1 4h2v1H1zM2 5h2v1H2zM3 4h2v1H3zM4 3h2v1H4zM5 2h2v1H5zM6 1h2v1H6z" />
              </svg>
            )}
          </button>
        );
      })}
      <span className="sr-only">Selected: {colorName(value)}</span>
    </div>
  );
}

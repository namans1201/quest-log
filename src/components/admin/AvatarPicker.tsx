"use client";

import { AvatarIcon } from "@/components/players/AvatarStage";
import { AVATARS } from "@/config/avatars";
import { onGroupKeyDown } from "./palette";

/**
 * Grid of every character. Roving tab stop: Tab lands on the selected tile, arrows move between tiles,
 * Enter / Space picks. Selected tile is marked by fill, a tick badge and a hard shadow (not colour alone).
 */
export function AvatarPicker({ value, accent, onChange, label = "Character" }: { value: string; accent: string; onChange: (id: string) => void; label?: string }) {
  const hasSelection = AVATARS.some((a) => a.id === value);
  return (
    <div className="@container">
      <div role="group" aria-label={label} onKeyDown={(e) => onGroupKeyDown(e, "[data-tile]")} className="grid grid-cols-3 gap-2 @[27rem]:grid-cols-4 @[35rem]:grid-cols-6">
        {AVATARS.map((a, i) => {
          const on = a.id === value;
          const stop = on || (!hasSelection && i === 0);
          return (
            <button
              key={a.id}
              type="button"
              data-tile
              aria-pressed={on}
              tabIndex={stop ? 0 : -1}
              onClick={() => onChange(a.id)}
              className="px-ring relative flex cursor-pointer flex-col items-center gap-1 border-[3px] border-abyss px-1 pt-2 pb-1.5 hover:brightness-95"
              style={{
                background: on ? "#85CED1" : "#FFFFFF",
                boxShadow: on ? "3px 3px 0 0 #0E2A33" : undefined,
                transform: on ? "translate(-1px,-1px)" : undefined,
              }}
            >
              <span className="flex h-12 w-full items-center justify-center overflow-hidden">
                <AvatarIcon avatar={a.id} accent={a.id === value ? accent : a.defaultColor} scale={2} />
              </span>
              <span className="font-pixel text-sm leading-none">{a.name}</span>
              {on && (
                <span aria-hidden className="absolute -top-[3px] -right-[3px] flex h-4 w-4 items-center justify-center border-[3px] border-abyss bg-sun">
                  <svg width="8" height="7" viewBox="0 0 8 7" shapeRendering="crispEdges">
                    <path fill="#0E2A33" d="M0 3h2v1H0zM1 4h2v1H1zM2 5h2v1H2zM3 4h2v1H3zM4 3h2v1H4zM5 2h2v1H5zM6 1h2v1H6z" />
                  </svg>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

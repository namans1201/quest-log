"use client";

/** Segmented toggle group sharing the toolbar control metrics (36px, 3px abyss border, 14px pixel font). */
export function PixelSegmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  className = "",
}: {
  value: T;
  onChange: (v: T) => void;
  options: readonly (readonly [T, string])[];
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div role="group" aria-label={ariaLabel} className={`px-ctl inline-flex shrink-0 overflow-hidden ${className}`}>
      {options.map(([v, label]) => {
        const on = value === v;
        return (
          <button
            key={v}
            type="button"
            onClick={() => onChange(v)}
            aria-pressed={on}
            className="px-ring-in flex h-full cursor-pointer items-center px-3 whitespace-nowrap"
            style={{ background: on ? "#0E2A33" : "#FFFFFF", color: on ? "#FFFFFF" : "#0E2A33", fontSize: "inherit", lineHeight: 1 }}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

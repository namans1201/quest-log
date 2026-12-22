"use client";

import { memo, useState } from "react";
import { Sprite } from "@/components/Sprite";

/** Heart toggle: filled red sprite when favourited, greyed sprite when not. Tiny transform-only pop on switch-on. */
export const FavButton = memo(function FavButton({
  on,
  name,
  onToggle,
  size = "md",
}: {
  on: boolean;
  name: string;
  onToggle: () => void;
  size?: "sm" | "md";
}) {
  const [touched, setTouched] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        setTouched(true);
        onToggle();
      }}
      aria-pressed={on}
      aria-label={on ? `Remove ${name} from favorites` : `Add ${name} to favorites`}
      title={on ? "Remove from favorites" : "Add to favorites"}
      className="px-ring flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center"
    >
      <span key={on ? "on" : "off"} className={`flex ${on ? (touched ? "heart-pop" : "") : "heart-off"}`}>
        <Sprite name="heart" scale={size === "sm" ? 2 : 3} />
      </span>
    </button>
  );
});

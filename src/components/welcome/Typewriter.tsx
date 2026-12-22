"use client";

import { useEffect, useState } from "react";

/**
 * Types each line out, holds, erases, then moves to the next. Reserves the full width/height of the
 * current line (hidden remainder) so nothing reflows while typing. Reduced motion shows the first line.
 */
export function Typewriter({ lines, className }: { lines: string[]; className?: string }) {
  const [state, setState] = useState({ line: 0, n: 0 });
  const [still, setStill] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const id = window.setTimeout(() => setStill(true), 0);
      return () => window.clearTimeout(id);
    }
    let line = 0;
    let n = 0;
    let dir: 1 | -1 = 1;
    let id = 0;
    const tick = () => {
      const len = lines[line].length;
      let wait = dir === 1 ? 42 : 18;
      n += dir;
      if (dir === 1 && n >= len) {
        n = len;
        dir = -1;
        wait = 2200;
      } else if (dir === -1 && n <= 0) {
        n = 0;
        dir = 1;
        line = (line + 1) % lines.length;
        wait = 350;
      }
      setState({ line, n });
      id = window.setTimeout(tick, wait);
    };
    id = window.setTimeout(tick, 500);
    return () => window.clearTimeout(id);
  }, [lines]);

  const text = lines[state.line];
  const shown = still ? text : text.slice(0, state.n);
  return (
    <p className={className} aria-label={lines.join(" ")}>
      <span aria-hidden>
        {shown}
        <span className="blink">▌</span>
        <span className="invisible">{text.slice(shown.length)}</span>
      </span>
    </p>
  );
}

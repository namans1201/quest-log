"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { Game } from "@/lib/types";
import { PasteBox } from "./PasteBox";

const FOCUSABLE = 'button:not([disabled]), textarea:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * "Did you clear X?" modal: centered and scrollable on small screens. Escape and a click outside mean "Not yet".
 * While open, page scroll is locked, the background is inert, Tab is trapped, and focus is restored afterwards.
 */
export function ClearDialog({
  game,
  onNotYet,
  onCleared,
  onPaste,
}: {
  game: Game;
  onNotYet: () => void;
  onCleared: () => void;
  onPaste: (text: string) => boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const notYetRef = useRef(onNotYet);
  useEffect(() => {
    notYetRef.current = onNotYet;
  });

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const behind = [...document.body.children].filter((el) => el !== root.current && !el.hasAttribute("inert"));
    behind.forEach((el) => el.setAttribute("inert", ""));
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        notYetRef.current();
      } else if (e.key === "Tab" && box.current) {
        const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        const a = document.activeElement;
        if (e.shiftKey && (a === first || a === box.current)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && a === last) {
          e.preventDefault();
          first.focus();
        } else if (!box.current.contains(a)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      behind.forEach((el) => el.removeAttribute("inert"));
      prev?.focus?.();
    };
  }, []);

  return createPortal(
    <div
      ref={root}
      className="fixed inset-0 z-40 overflow-y-auto bg-abyss/50"
      onMouseDown={(e) => {
        // the backdrop is this element or the centring wrapper; a drag that starts inside the box never counts
        if (!box.current?.contains(e.target as Node)) onNotYet();
      }}
    >
      <div className="flex min-h-full items-center justify-center p-4">
        <div
          ref={box}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ask-title"
          className="pixel-box pop flex w-full max-w-md flex-col gap-4 p-5 outline-none sm:p-6"
        >
          <h2 id="ask-title" className="font-display text-sm leading-relaxed break-words">
            {game.icon} Did you clear {game.name}?
          </h2>
          <p className="font-pixel">Paste your share text to log the score, or just tap Cleared.</p>
          <PasteBox compact onPaste={onPaste} />
          <div className="flex flex-wrap justify-end gap-2">
            <button className="pixel-btn" style={{ ["--bg" as string]: "#EEF9F8" }} onClick={onNotYet}>
              Not yet
            </button>
            <button className="pixel-btn" style={{ ["--bg" as string]: "#5BC27A" }} onClick={onCleared}>
              ✓ Cleared
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

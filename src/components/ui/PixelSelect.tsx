"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

export type PixelOption<T extends string> = { value: T; label: string };

/** 7x4 pixel chevron, drawn crisp. */
function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      width="14"
      height="8"
      viewBox="0 0 7 4"
      shapeRendering="crispEdges"
      aria-hidden
      className="shrink-0"
      style={{ transform: open ? "rotate(180deg)" : undefined }}
    >
      <path fill="#0E2A33" d="M0 0h7v1H0zM1 1h5v1H1zM2 2h3v1H2zM3 3h1v1H3z" />
    </svg>
  );
}

/**
 * Accessible pixel-styled replacement for a native <select>.
 * Button (aria-haspopup=listbox) + absolutely positioned listbox: opening never shifts layout.
 */
export function PixelSelect<T extends string>({
  value,
  onChange,
  options,
  label,
  ariaLabel,
  className = "",
}: {
  value: T;
  onChange: (v: T) => void;
  options: PixelOption<T>[];
  /** Short prefix shown inside the trigger, e.g. "Sort:". */
  label?: string;
  ariaLabel: string;
  className?: string;
}) {
  const uid = useId();
  const listId = `${uid}-list`;
  const optId = (i: number) => `${uid}-opt-${i}`;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ buf: "", t: 0 });

  const selIdx = Math.max(0, options.findIndex((o) => o.value === value));
  const current = options[selIdx];

  const openList = useCallback(() => {
    setActive(selIdx);
    setOpen(true);
  }, [selIdx]);

  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    if (refocus) btn.current?.focus();
  }, []);

  const choose = useCallback(
    (i: number) => {
      const o = options[i];
      if (o) onChange(o.value);
      close(true);
    },
    [options, onChange, close],
  );

  // Focus the listbox when it opens, and flip to right-aligned if it would overflow the viewport.
  useLayoutEffect(() => {
    if (!open) return;
    const el = list.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    const r = el.getBoundingClientRect();
    if (r.right > document.documentElement.clientWidth - 8) {
      el.style.left = "auto";
      el.style.right = "0";
    }
  }, [open]);

  // Keep the active option visible (only matters for long lists).
  useEffect(() => {
    if (open) document.getElementById(optId(active))?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, active]);

  // Outside pointer press closes (blur handles keyboard / focus moves).
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const onListKey = (e: React.KeyboardEvent) => {
    const last = options.length - 1;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((a) => Math.min(last, a + 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActive((a) => Math.max(0, a - 1));
        break;
      case "Home":
        e.preventDefault();
        setActive(0);
        break;
      case "End":
        e.preventDefault();
        setActive(last);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        choose(active);
        break;
      case "Escape":
        e.preventDefault();
        e.stopPropagation();
        close(true);
        break;
      case "Tab":
        setOpen(false);
        break;
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          // typeahead
          const t = typed.current;
          const now = performance.now();
          t.buf = now - t.t > 600 ? e.key.toLowerCase() : t.buf + e.key.toLowerCase();
          t.t = now;
          const from = t.buf.length === 1 ? active + 1 : active;
          const hit = [...options.keys()]
            .map((_, k) => (from + k) % options.length)
            .find((i) => options[i].label.toLowerCase().startsWith(t.buf));
          if (hit !== undefined) setActive(hit);
        }
    }
  };

  return (
    <div
      ref={wrap}
      className={`relative inline-block ${className}`}
      onBlur={(e) => {
        if (open && !wrap.current?.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={btn}
        type="button"
        className="px-ctl px-ring flex w-full cursor-pointer items-center gap-2 px-3 text-left"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`${ariaLabel}: ${current?.label ?? ""}`}
        onClick={() => (open ? close(false) : openList())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            openList();
          }
        }}
      >
        {label && <span className="text-lagoon">{label}</span>}
        <span className="flex-1 whitespace-nowrap">{current?.label}</span>
        <Chevron open={open} />
      </button>

      {open && (
        <ul
          ref={list}
          id={listId}
          role="listbox"
          tabIndex={-1}
          aria-label={ariaLabel}
          aria-activedescendant={optId(active)}
          onKeyDown={onListKey}
          className="absolute top-full left-0 z-30 mt-2 min-w-full border-[3px] border-abyss bg-white font-pixel text-sm outline-none"
          style={{ boxShadow: "4px 4px 0 0 #0E2A33" }}
        >
          {options.map((o, i) => {
            const sel = o.value === value;
            return (
              <li
                key={o.value}
                id={optId(i)}
                role="option"
                aria-selected={sel}
                // keep focus on the listbox so blur-to-close doesn't fire before click
                onMouseDown={(e) => e.preventDefault()}
                onMouseMove={() => active !== i && setActive(i)}
                onClick={() => choose(i)}
                className="flex h-9 cursor-pointer items-center gap-2 px-3 whitespace-nowrap"
                style={{ background: i === active ? "#B9E4E5" : undefined, fontWeight: sel ? 700 : undefined }}
              >
                <span className="inline-block w-3 text-center" aria-hidden>
                  {sel ? "■" : ""}
                </span>
                {o.label}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

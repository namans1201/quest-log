"use client";

import { useSyncExternalStore } from "react";

/**
 * One shared 1Hz ticker for the whole app.
 *
 * - module-level store read through useSyncExternalStore (no per-component intervals)
 * - a single timeout chain aligned to the wall-clock second boundary
 * - paused while the tab is hidden, refreshed immediately when it becomes visible
 * - Date.now() is only ever read from timers/effects, never during render
 */
let current: number | null = null;
let timer = 0;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

function schedule() {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    current = Date.now();
    emit();
    schedule();
  }, 1000 - (Date.now() % 1000) + 2);
}

function onVisibility() {
  if (document.visibilityState === "visible") {
    current = Date.now();
    emit();
    schedule();
  } else {
    window.clearTimeout(timer);
    timer = 0;
  }
}

function subscribe(l: () => void) {
  listeners.add(l);
  if (listeners.size === 1) {
    current = Date.now();
    document.addEventListener("visibilitychange", onVisibility);
    if (document.visibilityState === "visible") schedule();
  }
  return () => {
    listeners.delete(l);
    if (listeners.size === 0) {
      window.clearTimeout(timer);
      timer = 0;
      document.removeEventListener("visibilitychange", onVisibility);
    }
  };
}

/** Call from an effect so the first subscriber renders with a fresh timestamp. Returns the current time. */
export function primeClock(): number {
  if (!timer) current = Date.now();
  return current as number;
}

/**
 * Subscribe to the shared tick through a selector. The component re-renders only when the
 * selected (primitive) value changes, e.g. a minute-resolution value re-renders once a minute.
 * `select(null)` must be safe: it is what the server and the first client render see.
 */
export function useTick<T extends string | number | boolean | null>(select: (now: number | null) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => select(current),
    () => select(null),
  );
}

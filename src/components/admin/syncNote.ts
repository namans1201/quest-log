"use client";

import { useEffect, useState } from "react";
import { actions } from "@/lib/store";

export type Note = { bad: boolean; text: string } | null;

/** A message shown next to an action. Cleared when the page is left, so it is never stale on return. */
export function useNote() {
  const [note, setNote] = useState<Note>(null);
  // `cacheComponents` keeps the page mounted when navigating away; effects are torn down, state is not.
  useEffect(() => () => setNote(null), []);
  return [note, setNote] as const;
}

/** After an optimistic change: a note if the server refused it or hasn't received it yet, else null. */
export async function uploadNote(): Promise<Note> {
  const r = await actions.confirmSync();
  if (r.error) return { bad: true, text: `Not saved: ${r.error}` };
  if (r.waiting) return { bad: true, text: "Not uploaded yet. It is saved on this device and will be retried." };
  return null;
}

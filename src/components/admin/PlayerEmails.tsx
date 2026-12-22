"use client";

import { useId, useRef, useState } from "react";
import { actions } from "@/lib/store";
import { isEmail } from "@/lib/sync-merge";
import type { Member, Player } from "@/lib/types";
import { ConfirmDialog } from "./ConfirmDialog";
import { NoteLine } from "./NoteLine";
import { useNote } from "./syncNote";

/** The Google accounts that sign in as one player (sync mode). */
export function PlayerEmails({ player, emails }: { player: Player; emails: readonly Member[] }) {
  const uid = useId();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<Member | null>(null);
  const [note, setNote] = useNote();
  const input = useRef<HTMLInputElement>(null);

  const add = async () => {
    const email = draft.trim().toLowerCase();
    if (!isEmail(email)) {
      setNote({ bad: true, text: "Enter a valid email" });
      input.current?.focus();
      return;
    }
    setBusy(true);
    setNote(null);
    const res = await actions.linkEmail(email, player.id);
    setBusy(false);
    if (res.ok) {
      setDraft("");
      setNote({ bad: false, text: `${email} can now sign in.` });
    } else setNote({ bad: true, text: res.error });
  };

  const remove = async (m: Member) => {
    setRemoving(null);
    setBusy(true);
    setNote(null);
    const res = await actions.unlinkEmail(m.email);
    setBusy(false);
    setNote(res.ok ? { bad: false, text: `Removed ${m.email}.` } : { bad: true, text: `Not removed: ${res.error}` });
    input.current?.focus();
  };

  return (
    <div className="flex flex-col gap-2 border-t-[3px] border-dashed border-abyss/30 pt-3">
      <p className="font-display text-[10px]">Google sign-in</p>
      {emails.length === 0 ? (
        <p className="font-pixel text-base text-berry">Can&apos;t sign in yet: add their Google email</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {emails.map((m) => (
            <li key={m.email} className="flex items-center justify-between gap-2">
              <span className="min-w-0 font-pixel text-base [overflow-wrap:anywhere]">{m.email}</span>
              <button
                type="button"
                className="pixel-btn shrink-0"
                style={{ ["--bg" as string]: "#EEF9F8" }}
                disabled={busy}
                onClick={() => setRemoving(m)}
                aria-label={`Remove ${m.email}`}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        noValidate
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <label htmlFor={`${uid}-email`} className="sr-only">
          Google email for {player.name}
        </label>
        <input
          ref={input}
          id={`${uid}-email`}
          type="email"
          className="px-ctl px-ring min-w-0 flex-1 px-3"
          value={draft}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="name@gmail.com"
          onChange={(e) => {
            setDraft(e.target.value);
            setNote(null);
          }}
        />
        <button type="submit" className="pixel-btn shrink-0" disabled={busy || !draft.trim()} aria-label={`Add email for ${player.name}`}>
          Add
        </button>
      </form>
      <NoteLine note={note} />

      {removing && (
        <ConfirmDialog
          title="Remove this email?"
          confirmLabel="Remove email"
          cancelLabel="Keep"
          onCancel={() => setRemoving(null)}
          onConfirm={() => void remove(removing)}
        >
          <p className="[overflow-wrap:anywhere]">
            <strong>{removing.email}</strong>
          </p>
          <p>
            {removing.isAdmin
              ? `You stay the admin, but this account stops being ${player.name} immediately.`
              : "Their access ends immediately, on every device."}{" "}
            {player.name}&apos;s history is kept.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

"use client";

import { useId, useRef, useState } from "react";
import { AvatarStage } from "@/components/players/AvatarStage";
import { avatarById } from "@/config/avatars";
import { actions } from "@/lib/store";
import type { Member, Player } from "@/lib/types";
import { AvatarPicker } from "./AvatarPicker";
import { ColorPicker } from "./ColorPicker";
import { ConfirmDialog } from "./ConfirmDialog";
import { NoteLine } from "./NoteLine";
import { MAX_NAME, checkName, colorName } from "./palette";
import { PlayerEmails } from "./PlayerEmails";
import { uploadNote, useNote } from "./syncNote";

const GHOST = { ["--bg" as string]: "#EEF9F8" };
const DANGER = { ["--bg" as string]: "#EF476F", ["--fg" as string]: "#fff" };

export function PlayerCard({
  player,
  others,
  cleared,
  isLast,
  synced,
  emails,
  onRemoved,
}: {
  player: Player;
  /** Every other player (for the duplicate-name check). */
  others: readonly Player[];
  cleared: number | null;
  isLast: boolean;
  synced: boolean;
  /** Accounts that sign in as this player (sync mode). */
  emails: readonly Member[];
  onRemoved: () => void;
}) {
  const uid = useId();
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(player.name);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const renameBtn = useRef<HTMLButtonElement>(null);
  const [note, setNote] = useNote();
  const isAdmin = emails.some((m) => m.isAdmin);

  const change = async (patch: Parameters<typeof actions.updatePlayer>[1]) => {
    setNote(null);
    actions.updatePlayer(player.id, patch);
    setNote(await uploadNote());
  };
  const avatar = avatarById(player.avatar);

  const refocusRename = () => requestAnimationFrame(() => renameBtn.current?.focus());

  const startRename = () => {
    setDraft(player.name);
    setError(null);
    setRenaming(true);
  };
  const cancelRename = () => {
    setRenaming(false);
    setError(null);
    refocusRename();
  };
  const saveRename = () => {
    const res = checkName(draft, others);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    if (res.name !== player.name) void change({ name: res.name });
    setRenaming(false);
    setError(null);
    refocusRename();
  };

  return (
    <li className="pixel-box flex flex-col" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div className="border-b-[3px] border-abyss">
        <AvatarStage avatar={player.avatar} accent={player.color} active={hover || open} title={`${player.name}, ${avatar.name}`} />
      </div>

      <div className="flex flex-col gap-3 p-3">
        {renaming ? (
          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              saveRename();
            }}
          >
            <label htmlFor={`${uid}-name`} className="font-display text-[10px]">
              Rename
            </label>
            <div className="flex items-stretch gap-2">
              <input
                id={`${uid}-name`}
                className="px-ctl px-ring min-w-0 flex-1 px-3"
                value={draft}
                maxLength={MAX_NAME}
                autoFocus
                autoComplete="off"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${uid}-err` : undefined}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    cancelRename();
                  }
                }}
              />
              <span className="self-center font-pixel text-sm text-lagoon" aria-hidden>
                {draft.length}/{MAX_NAME}
              </span>
            </div>
            {error && (
              <p id={`${uid}-err`} role="alert" className="font-pixel text-base text-berry">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <button type="submit" className="pixel-btn">
                Save
              </button>
              <button type="button" className="pixel-btn" style={GHOST} onClick={cancelRename}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate font-display text-xs uppercase sm:text-sm">{player.name}</h3>
              {isAdmin && <p className="mt-1.5 inline-block border-2 border-abyss bg-sun px-1.5 font-pixel text-sm">Admin</p>}
              <p className="mt-1.5 flex flex-wrap items-center gap-x-2 font-pixel text-base text-lagoon">
                <span>{avatar.name}</span>
                <span aria-hidden>·</span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 border-2 border-abyss" style={{ background: player.color }} aria-hidden />
                  {colorName(player.color)}
                </span>
                <span aria-hidden>·</span>
                <span>{cleared === null ? "..." : `${cleared} cleared today`}</span>
              </p>
            </div>
            <button ref={renameBtn} type="button" className="pixel-btn shrink-0" style={GHOST} onClick={startRename} aria-label={`Rename ${player.name}`}>
              Rename
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="button" className="pixel-btn" style={GHOST} aria-expanded={open} aria-controls={`${uid}-look`} onClick={() => setOpen((o) => !o)}>
            {open ? "Done" : "Character & colour"}
          </button>
          <button type="button" className="pixel-btn" style={DANGER} onClick={() => setConfirming(true)} aria-label={`Delete ${player.name}`}>
            Delete
          </button>
        </div>

        {open && (
          <div id={`${uid}-look`} className="flex flex-col gap-3 border-t-[3px] border-dashed border-abyss/30 pt-3">
            <div className="flex flex-col gap-2">
              <p className="font-display text-[10px]">Character</p>
              <p className="font-pixel text-sm text-lagoon">Arrow keys to move, Enter to pick.</p>
              <AvatarPicker value={player.avatar} accent={player.color} onChange={(id) => void change({ avatar: id })} />
            </div>
            <div className="flex flex-col gap-2">
              <p className="font-display text-[10px]">Colour</p>
              <ColorPicker value={player.color} onChange={(c) => void change({ color: c })} />
            </div>
          </div>
        )}

        <NoteLine note={note} />
        {synced && <PlayerEmails player={player} emails={emails} />}
      </div>

      {confirming && (
        <ConfirmDialog
          title={`Delete ${player.name}?`}
          confirmLabel={`Delete ${player.name}`}
          cancelLabel="Keep"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            actions.removePlayer(player.id);
            onRemoved();
          }}
        >
          <p>
            This removes <strong>{player.name}</strong> and all their history, records and favourites, {synced ? "for everyone on every device" : "on this device"}.
          </p>
          {synced && <p>{isAdmin ? "You stay the admin, but will have no player until you link your email to one." : "Their emails lose access immediately."}</p>}
          <p className="text-berry">This cannot be undone.{isLast ? " They are the only player, so the board will be empty." : ""}</p>
        </ConfirmDialog>
      )}
    </li>
  );
}

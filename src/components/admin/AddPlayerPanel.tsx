"use client";

import { useId, useRef, useState } from "react";
import { AvatarStage } from "@/components/players/AvatarStage";
import { AVATARS, avatarById } from "@/config/avatars";
import { actions, useStore } from "@/lib/store";
import { isEmail } from "@/lib/sync-merge";
import type { Member, Player } from "@/lib/types";
import { AvatarPicker } from "./AvatarPicker";
import { ColorPicker } from "./ColorPicker";
import { NoteLine } from "./NoteLine";
import { MAX_NAME, MAX_PLAYERS, checkName } from "./palette";
import { uploadNote, useNote, type Note } from "./syncNote";

export function AddPlayerPanel({ players, synced, members }: { players: readonly Player[]; synced: boolean; members: readonly Member[] }) {
  const uid = useId();
  const currentId = useStore((s) => s.currentPlayerId);
  const count = players.length;
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState<string>(AVATARS[count % AVATARS.length].id);
  const [color, setColor] = useState<string>(AVATARS[count % AVATARS.length].defaultColor);
  const [colorPicked, setColorPicked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useNote();
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const full = count >= MAX_PLAYERS;

  const pickAvatar = (id: string) => {
    setAvatar(id);
    if (!colorPicked) setColor(avatarById(id).defaultColor);
  };

  // live duplicate hint while typing
  const live = name.trim() ? checkName(name, players) : null;
  const shownError = error ?? (live && !live.ok ? live.error : null);

  const upload = async (player: Player, address: string): Promise<Note> => {
    const note = await uploadNote();
    if (note && !note.text.startsWith("Not uploaded")) return { bad: true, text: `${player.name} wasn't added. ${note.text}` };
    if (address) {
      const res = await actions.linkEmail(address, player.id);
      if (!res.ok) return { bad: true, text: `${player.name} was created, but their email was not added: ${res.error}. Add it on their card.` };
      return { bad: false, text: `Added ${player.name}. They can now sign in with ${address}.` };
    }
    return note ? { bad: true, text: `${player.name}: ${note.text}` } : { bad: false, text: `Added ${player.name}.` };
  };

  const add = async () => {
    if (full || busy) return;
    const res = checkName(name, players);
    if (!res.ok) {
      setError(res.error);
      input.current?.focus();
      return;
    }
    const address = synced ? email.trim().toLowerCase() : "";
    if (address) {
      const taken = members.find((m) => m.email === address && m.playerId);
      const bad = !isEmail(address) ? "Enter a valid email" : taken ? `That email is already linked to ${players.find((p) => p.id === taken.playerId)?.name ?? "another player"}` : null;
      if (bad) {
        setEmailError(bad);
        return;
      }
    }
    const player = { id: `u-${Date.now().toString(36)}`, name: res.name, avatar, color };
    actions.addPlayer(player);
    actions.choosePlayer(currentId); // adding someone here shouldn't switch who is playing on this device
    setDone(synced ? null : { bad: false, text: `Added ${res.name}.` });
    setEmail("");
    setEmailError(null);
    setName("");
    setError(null);
    setColorPicked(false);
    const next = AVATARS[(count + 1) % AVATARS.length];
    setAvatar(next.id);
    setColor(next.defaultColor);
    input.current?.focus();
    if (synced) {
      setBusy(true);
      setDone({ bad: false, text: `Saving ${player.name}...` });
      setDone(await upload(player, address));
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby={`${uid}-h`} className="pixel-box flex flex-col gap-4 p-4">
      <h2 id={`${uid}-h`} className="font-display text-xs">
        Add player
      </h2>
      {full && <NoteLine note={done} />}
      {full ? (
        <p className="font-pixel text-lg text-lagoon">The board is full ({MAX_PLAYERS} players). Delete someone to add a new player.</p>
      ) : (
        <form
          className="grid gap-4 md:grid-cols-[11rem_1fr]"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <div className="border-[3px] border-abyss self-start">
            <AvatarStage avatar={avatar} accent={color} active size="card" title={`Preview: ${avatarById(avatar).name}`} />
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-col gap-2">
              <label htmlFor={`${uid}-name`} className="font-display text-[10px]">
                Name
              </label>
              <div className="flex items-center gap-2">
                <input
                  ref={input}
                  id={`${uid}-name`}
                  className="px-ctl px-ring min-w-0 flex-1 px-3"
                  value={name}
                  maxLength={MAX_NAME}
                  autoComplete="off"
                  placeholder="AAA"
                  aria-invalid={shownError ? true : undefined}
                  aria-describedby={shownError ? `${uid}-err` : undefined}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError(null);
                    setDone(null);
                  }}
                />
                <span className="font-pixel text-sm text-lagoon" aria-hidden>
                  {name.length}/{MAX_NAME}
                </span>
              </div>
              {shownError && (
                <p id={`${uid}-err`} role="alert" className="font-pixel text-base text-berry">
                  {shownError}
                </p>
              )}
            </div>
            {synced && (
              <div className="flex flex-col gap-2">
                <label htmlFor={`${uid}-email`} className="font-display text-[10px] leading-relaxed">
                  Their Google email (optional)
                </label>
                <input
                  id={`${uid}-email`}
                  type="email"
                  className="px-ctl px-ring w-full min-w-0 px-3"
                  value={email}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="name@gmail.com"
                  aria-invalid={emailError ? true : undefined}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setEmailError(null);
                  }}
                />
                {emailError && (
                  <p role="alert" className="font-pixel text-base text-berry">
                    {emailError}
                  </p>
                )}
              </div>
            )}
            <div className="flex flex-col gap-2">
              <p className="font-display text-[10px]">Character</p>
              <p className="font-pixel text-sm text-lagoon">Arrow keys to move, Enter to pick.</p>
              <AvatarPicker value={avatar} accent={color} onChange={pickAvatar} />
            </div>
            <div className="flex flex-col gap-2">
              <p className="font-display text-[10px]">Colour</p>
              <ColorPicker
                value={color}
                onChange={(c) => {
                  setColor(c);
                  setColorPicked(true);
                }}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" className="pixel-btn" disabled={busy}>
                Add player
              </button>
              <NoteLine note={done} />
            </div>
          </div>
        </form>
      )}
    </section>
  );
}


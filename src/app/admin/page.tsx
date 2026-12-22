"use client";

import { useRef } from "react";
import Link from "next/link";
import { AddPlayerPanel } from "@/components/admin/AddPlayerPanel";
import { NoteLine } from "@/components/admin/NoteLine";
import { PlayerCard } from "@/components/admin/PlayerCard";
import { MAX_PLAYERS } from "@/components/admin/palette";
import { uploadNote, useNote } from "@/components/admin/syncNote";
import { gameById, gameDay } from "@/lib/games";
import { actions, useStore, type State } from "@/lib/store";
import { useTick } from "@/lib/useNow";

const GHOST = { ["--bg" as string]: "#EEF9F8" };

const STATUS_LABEL: Record<State["syncStatus"], { text: string; color: string }> = {
  idle: { text: "Idle", color: "#B9E4E5" },
  syncing: { text: "Syncing...", color: "#FFD166" },
  synced: { text: "Synced", color: "#5BC27A" },
  offline: { text: "Offline, will retry", color: "#FF7A59" },
  error: { text: "Problem, retrying", color: "#EF476F" },
};

function ago(now: number | null, t: number | null): string {
  if (!t) return "never";
  if (now === null) return "...";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return new Date(t).toLocaleString();
}

export default function AdminPage() {
  const players = useStore((s) => s.players);
  const records = useStore((s) => s.records);
  const mode = useStore((s) => s.mode);
  const syncStatus = useStore((s) => s.syncStatus);
  const lastSyncedAt = useStore((s) => s.lastSyncedAt);
  const syncError = useStore((s) => s.syncError);
  const pendingOps = useStore((s) => s.pendingOps);
  const hydrated = useStore((s) => s.hydrated);
  const auth = useStore((s) => s.auth);
  const me = useStore((s) => s.me);
  const members = useStore((s) => s.members);
  const now = useTick((n) => (n === null ? null : Math.floor(n / 15_000) * 15_000));
  const [backup, setBackup] = useNote();
  const [removed, setRemoved] = useNote();
  const fileRef = useRef<HTMLInputElement>(null);
  const playersHeading = useRef<HTMLHeadingElement>(null);

  const clearedToday = (playerId: string): number | null => {
    if (now === null) return null;
    let n = 0;
    for (const r of records) {
      if (r.playerId !== playerId) continue;
      const g = gameById.get(r.gameId);
      if (g && gameDay(g, now).day === r.day) n++;
    }
    return n;
  };

  const exportBackup = () => {
    const blob = new Blob([actions.exportJSON()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `questlog-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackup({ bad: false, text: "Backup downloaded." });
  };

  const importBackup = async (file: File | undefined) => {
    if (!file) return;
    try {
      actions.importJSON(await file.text());
      setBackup({ bad: false, text: mode === "sync" ? "Backup restored. Uploading..." : "Backup restored." });
      if (mode === "sync") setBackup((await uploadNote()) ?? { bad: false, text: "Backup restored and uploaded." });
    } catch {
      setBackup({ bad: true, text: "That file isn't a valid QuestLog backup." });
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const status = STATUS_LABEL[syncStatus];
  const synced = mode === "sync";

  const onRemoved = async (name: string) => {
    requestAnimationFrame(() => playersHeading.current?.focus());
    setRemoved(null);
    const note = await uploadNote();
    setRemoved(note && { ...note, text: `${name}: ${note.text}` });
  };

  const gate = !hydrated ? "loading" : synced && !(auth === "member" && me?.isAdmin) ? "denied" : null;
  if (gate) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 px-4 py-16 text-center">
        {gate === "loading" ? (
          <p role="status" className="font-display text-xs">
            Loading...
          </p>
        ) : (
          <div className="pixel-box flex flex-col items-center gap-5 p-6">
            <h1 className="font-display text-sm leading-relaxed">Only the admin can manage players</h1>
            <div className="flex flex-wrap justify-center gap-3">
              {auth === "signed-out" && (
                <button className="pixel-btn" onClick={() => actions.signIn("/admin")}>
                  Sign in with Google
                </button>
              )}
              <Link href="/board" className="pixel-btn" style={GHOST}>
                Board
              </Link>
            </div>
          </div>
        )}
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-4 py-8">
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-2xl text-abyss drop-shadow-[3px_3px_0_#85CED1] sm:text-3xl">ADMIN</h1>
          <nav aria-label="Pages" className="flex gap-2">
            <Link href="/" className="pixel-btn" style={GHOST}>
              Title screen
            </Link>
            <Link href="/board" className="pixel-btn" style={GHOST}>
              Board
            </Link>
          </nav>
        </div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2 font-pixel text-lg text-lagoon">
          <span className="px-ctl inline-flex items-center gap-2 px-3" data-testid="mode-badge">
            <span className="inline-block h-3 w-3 border-2 border-abyss" style={{ background: synced ? "#5BC27A" : "#FFD166" }} aria-hidden />
            {synced ? "Synced" : "Local"}
          </span>
          {synced
            ? "Players and scores are shared with everyone you add."
            : "Saved in this browser only. Sign-in and sharing turn on once Supabase is connected (docs/DEPLOY.md)."}
        </p>
      </header>

      {synced && (
        <section aria-labelledby="status-h" className="pixel-box flex flex-col gap-2 p-4">
          <h2 id="status-h" className="font-display text-xs">
            Sync status
          </h2>
          <p className="flex flex-wrap items-center gap-2 font-pixel text-lg">
            <span className="inline-block h-3 w-3 border-2 border-abyss" style={{ background: status.color }} aria-hidden />
            {status.text}
            <span aria-hidden>·</span>
            last sync {ago(now, lastSyncedAt)}
            {pendingOps > 0 && ` · ${pendingOps} change${pendingOps === 1 ? "" : "s"} waiting to upload`}
          </p>
          {syncError && (
            <p role="alert" className="font-pixel text-base text-berry">
              {syncError}
            </p>
          )}
          <div>
            <button className="pixel-btn" style={GHOST} onClick={() => void actions.syncNow()} disabled={syncStatus === "syncing"}>
              Sync now
            </button>
          </div>
        </section>
      )}

      <section aria-labelledby="players-h" className="flex flex-col gap-4">
        <h2 id="players-h" ref={playersHeading} tabIndex={-1} className="font-display text-xs outline-none">
          Players ({players.length}/{MAX_PLAYERS})
        </h2>
        {players.length === 0 && <p className="font-pixel text-lg text-lagoon">Nobody here yet. Add the first player below.</p>}
        <NoteLine note={removed} />
        <ul className="grid gap-6 md:grid-cols-2">
          {players.map((p) => (
            <PlayerCard
              key={p.id}
              player={p}
              others={players.filter((o) => o.id !== p.id)}
              cleared={clearedToday(p.id)}
              isLast={players.length === 1}
              synced={synced}
              emails={members.filter((m) => m.playerId === p.id)}
              onRemoved={() => void onRemoved(p.name)}
            />
          ))}
        </ul>
      </section>

      <AddPlayerPanel players={players} synced={synced} members={members} />

      <section aria-labelledby="backup-h" className="pixel-box flex flex-col gap-3 p-4">
        <h2 id="backup-h" className="font-display text-xs">
          Backup
        </h2>
        <p className="font-pixel text-base text-lagoon">
          Export saves players, favourites and the last {synced ? "45 days of " : ""}records to a file. Import restores from one
          {synced ? " (it merges into the synced data)" : ""}.
        </p>
        <div className="flex flex-wrap gap-2">
          <button className="pixel-btn" onClick={exportBackup}>
            Export JSON
          </button>
          <button className="pixel-btn" style={GHOST} onClick={() => fileRef.current?.click()}>
            Import JSON
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void importBackup(e.target.files?.[0])} />
        </div>
        <NoteLine note={backup} />
      </section>
    </main>
  );
}

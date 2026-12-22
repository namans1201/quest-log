"use client";

import { useState } from "react";
import { Sprite } from "@/components/Sprite";

export function PasteBox({ onPaste, compact }: { onPaste: (text: string) => boolean; compact?: boolean }) {
  const [text, setText] = useState("");
  const submit = (t: string) => {
    if (!t.trim()) return;
    if (onPaste(t)) setText("");
  };
  return (
    <section
      className={compact ? "" : "pixel-box flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:p-4"}
      style={compact ? undefined : { ["--bg" as string]: "#FFFFFF" }}
    >
      {!compact && (
        <div className="flex shrink-0 items-center gap-2">
          <Sprite name="star" scale={3} />
          <span className="font-display text-[10px] leading-relaxed">
            Paste a result
            <br />
            <span className="font-pixel text-sm text-lagoon normal-case">auto-clears the quest</span>
          </span>
        </div>
      )}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onPaste={(e) => {
          const t = e.clipboardData.getData("text");
          if (t) {
            e.preventDefault();
            setText(t);
            submit(t);
          }
        }}
        rows={compact ? 3 : 1}
        aria-label="Paste your share text"
        placeholder="Wordle 2,006 3/6 🟩🟩🟩🟩🟩 …"
        className="min-h-10 w-full flex-1 resize-y border-[3px] border-dashed border-abyss/50 bg-foam px-3 py-2 font-pixel outline-none focus:border-solid focus:border-abyss"
      />
      {(!compact || text.trim()) && (
        <button className={`pixel-btn shrink-0 ${compact ? "mt-2" : ""}`} onClick={() => submit(text)}>
          Log it
        </button>
      )}
    </section>
  );
}

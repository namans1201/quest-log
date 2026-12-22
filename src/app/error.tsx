"use client"; // error boundaries must be client components

import { useEffect } from "react";
import Link from "next/link";
import { Sprite } from "@/components/Sprite";

export default function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex flex-1 items-center justify-center bg-foam p-6">
      <div className="pixel-box flex max-w-md flex-col items-center gap-4 p-8 text-center" style={{ ["--bg" as string]: "#FFFFFF" }} role="alert">
        <Sprite name="fish" scale={5} />
        <h1 className="font-display text-sm leading-relaxed">Something went wrong</h1>
        <button type="button" className="pixel-btn" onClick={() => retry()}>
          Try again
        </button>
        <Link href="/" className="px-ring font-pixel underline underline-offset-2">
          Back to home
        </Link>
      </div>
    </main>
  );
}

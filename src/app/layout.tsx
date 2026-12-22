import type { Metadata, Viewport } from "next";
import { Press_Start_2P, Pixelify_Sans, VT323 } from "next/font/google";
import "./globals.css";

const pressStart = Press_Start_2P({ weight: "400", subsets: ["latin"], variable: "--font-press-start" });
const pixelify = Pixelify_Sans({ subsets: ["latin"], variable: "--font-pixelify" });
const vt323 = VT323({ weight: "400", subsets: ["latin"], variable: "--font-vt323" });

export const metadata: Metadata = {
  title: "QuestLog — your daily games, one board",
  description: "Track the daily puzzle games you play — Wordle, Connections, Globle and friends — with reset timers and streaks.",
};

export const viewport: Viewport = {
  themeColor: "#85CED1",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${pressStart.variable} ${pixelify.variable} ${vt323.variable} h-full antialiased`}>
      <body suppressHydrationWarning className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

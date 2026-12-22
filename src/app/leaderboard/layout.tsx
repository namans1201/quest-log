import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Leaderboard · QuestLog",
  robots: { index: false, follow: false },
};

export default function LeaderboardLayout({ children }: LayoutProps<"/leaderboard">) {
  return children;
}

import type { Player } from "@/lib/types";

/**
 * Predefined players shown on the "Choose your player" screen.
 * Edit names here (or later via env/config) — no passwords in v0.
 */
export const DEFAULT_PLAYERS: Player[] = [
  { id: "p1", name: "Player 1", avatar: "diver", color: "#85CED1" },
  { id: "p2", name: "Player 2", avatar: "crab", color: "#FF7A59" },
  { id: "p3", name: "Player 3", avatar: "fish", color: "#FFD166" },
  { id: "p4", name: "Player 4", avatar: "octo", color: "#9B7EDE" },
];

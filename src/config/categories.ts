import type { Category } from "@/lib/types";

export const CATEGORIES: Record<Category, { label: string; color: string; icon: string }> = {
  word: { label: "Word", color: "#85CED1", icon: "🔤" },
  logic: { label: "Logic & Math", color: "#9B7EDE", icon: "🧩" },
  geography: { label: "Geography", color: "#5BC27A", icon: "🌍" },
  trivia: { label: "Trivia & Wiki", color: "#FFD166", icon: "💡" },
  movies: { label: "Movies & TV", color: "#FF7A59", icon: "🎬" },
  music: { label: "Music", color: "#EF476F", icon: "🎵" },
  sports: { label: "Sports", color: "#4D8DE8", icon: "🏀" },
  "video-games": { label: "Video Games", color: "#B565C9", icon: "🎮" },
  visual: { label: "Visual", color: "#3FA3A8", icon: "🖼️" },
};

export const CATEGORY_ORDER = Object.keys(CATEGORIES) as Category[];

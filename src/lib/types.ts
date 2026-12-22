import type { ResetRule } from "./time";

export type Category =
  | "word"
  | "logic"
  | "geography"
  | "trivia"
  | "movies"
  | "music"
  | "sports"
  | "video-games"
  | "visual";

/** One share-text shape per `type`; see `readResult` in ./games.ts. */
export type ResultRule =
  /** `score` is a template ("$1/6"); a group that didn't match, or "X", is a failed try (`miss` replaces it). */
  | { type: "match"; pattern: string; score: string; miss?: string }
  /** A row of squares (group 1 of `pattern`): which one is the first green. */
  | { type: "squares"; pattern: string; size: number }
  /** How often `mark` appears, in a text that also contains `needs`. */
  | { type: "marks"; needs: string; mark: string }
  /** `size` lines matching `line`; how many have group 1 equal to `hit`. */
  | { type: "lines"; line: string; hit: string; size: number }
  /** A grid of `width` squares per guess, solved when the last row is all green. */
  | { type: "rows"; width: number }
  | { type: "connections" }
  | { type: "quordle" };

export type Game = {
  id: string;
  name: string;
  url: string;
  publisher: string;
  category: Category;
  /** Single emoji used as the card's icon. */
  icon: string;
  description: string;
  cadence: "daily" | "weekly" | "multiple-per-day";
  paywall?: "none" | "account" | "subscription" | "partial";
  reset: ResetRule;
  /** Puzzle number on `epoch` (YYYY-MM-DD, in the game's puzzle-day terms) is `epochNumber`. */
  numbering?: { epoch: string; epochNumber: number };
  /** Regex (source string, case-insensitive) matched against the first lines of a pasted share text. Group 1 = puzzle number if present. */
  shareRegex?: string;
  /** Stronger whole-text detector (e.g. the game's URL or hashtag); checked before any shareRegex. */
  shareDetect?: string;
  /** In the default lineup new players start with. */
  starter?: boolean;
  /** How to read a result from this game's share text. Missing = no score is ever read. */
  result?: ResultRule;
  /** Which way a result is better; set for every game with `result`. */
  better?: "low" | "high";
  /** What the score counts, for the leaderboard: "guesses", "points", "time"... */
  unit?: string;
  /** How sure the research is about the reset time. */
  resetConfidence?: "high" | "medium" | "low";
  /** Extra links shown on the card, e.g. a party/multiplayer mode. */
  links?: { label: string; url: string }[];
  notes?: string;
};

export type Player = {
  id: string;
  name: string;
  /** Key into the avatar sprite set. */
  avatar: string;
  color: string;
};

export type PlayRecord = {
  playerId: string;
  gameId: string;
  /** Puzzle day key (YYYY-MM-DD in the game's reset zone). */
  day: string;
  at: number;
  /** Optional result, e.g. "4/6", parsed from pasted share text. */
  score?: string;
  puzzleNumber?: number;
  shareText?: string;
};

/** Editable parts of a player (admin page / `actions.updatePlayer`). */
export type PlayerPatch = Partial<Pick<Player, "name" | "avatar" | "color">>;

/** Who is signed in (sync mode). `member` = linked to a player or an admin. */
export type Me = { email: string | null; member: boolean; isAdmin: boolean; playerId: string | null };
/** An email allowed to sign in, and the player it signs in as. Only ever sent to the admin. */
export type Member = { email: string; playerId: string | null; isAdmin: boolean };
/** "local" = no sign-in on this deployment; "unknown" until the first answer from the server. */
export type AuthState = "local" | "unknown" | "signed-out" | "not-member" | "member";

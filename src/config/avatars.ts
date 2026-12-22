/**
 * Single source of truth for the player characters.
 * `id` is what gets saved on a Player (Player.avatar), so never rename or reuse one.
 * New characters may be appended; the order here is the order shown in pickers.
 *
 * `defaultColor` is the card background when selected and the player's accent elsewhere. All twelve
 * are deliberately different hues (red, orange, yellow, lime, green, mint, azure, periwinkle, violet,
 * magenta, pink, slate) and none is the aqua of the water they swim in. Keep any new one distinct too.
 */

export type AvatarBehavior =
  | "snorkel" // swims across with bubbles streaming from the snorkel
  | "scuttle" // runs sideways along the sand, claws snapping
  | "swim" // swims across the water, flips at the ends, blows bubbles
  | "wiggle" // legs wave, bobs, squirts a puff of ink now and then
  | "paddle" // slow, steady flipper paddling
  | "pulse" // pulses upward and drifts
  | "curl" // bobs upright, curling its tail
  | "circle" // loops through the water, fin cutting the surface
  | "spout" // surfaces and spouts water
  | "puff" // inflates and deflates
  | "twinkle" // spins and twinkles on the sand
  | "glint"; // swims with a glinting tusk

export type AvatarDef = {
  id: string;
  name: string;
  /** Suggested colour when a new player picks this character. */
  defaultColor: string;
  behavior: AvatarBehavior;
};

export const AVATARS = [
  // the original four (saved players use these ids)
  { id: "diver", name: "Diver", defaultColor: "#2ED8B0", behavior: "snorkel" },
  { id: "crab", name: "Crab", defaultColor: "#F5584B", behavior: "scuttle" },
  { id: "fish", name: "Fish", defaultColor: "#FF80AA", behavior: "swim" },
  { id: "octo", name: "Octopus", defaultColor: "#B771F4", behavior: "wiggle" },
  // newcomers
  { id: "turtle", name: "Turtle", defaultColor: "#3DBB55", behavior: "paddle" },
  { id: "jelly", name: "Jellyfish", defaultColor: "#F04FD0", behavior: "pulse" },
  { id: "seahorse", name: "Seahorse", defaultColor: "#B8E236", behavior: "curl" },
  { id: "shark", name: "Shark", defaultColor: "#9AA8C2", behavior: "circle" },
  { id: "whale", name: "Whale", defaultColor: "#2AB0F4", behavior: "spout" },
  { id: "puffer", name: "Pufferfish", defaultColor: "#FFD93A", behavior: "puff" },
  { id: "star", name: "Starfish", defaultColor: "#FF8A1F", behavior: "twinkle" },
  { id: "narwhal", name: "Narwhal", defaultColor: "#888FF2", behavior: "glint" },
] as const satisfies readonly AvatarDef[];

export type AvatarId = (typeof AVATARS)[number]["id"];

export const AVATAR_IDS: readonly AvatarId[] = AVATARS.map((a) => a.id);

const ID_SET: ReadonlySet<string> = new Set(AVATAR_IDS);

export function isAvatarId(v: unknown): v is AvatarId {
  return typeof v === "string" && ID_SET.has(v);
}

/** Look up a character; unknown ids (old data, typos) fall back to the diver. */
export function avatarById(id: unknown): AvatarDef {
  return AVATARS.find((a) => a.id === id) ?? AVATARS[0];
}

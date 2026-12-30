/** Hangout types. Gold is left out on purpose: it always means "everyone". */
export const KINDS = [
  { id: "food", emoji: "🌮", label: "Food", title: "Food run", color: "#ffb48a" },
  { id: "movie", emoji: "🎬", label: "Movie", title: "Movie night", color: "#c3b0ff" },
  { id: "sports", emoji: "🏀", label: "Sports", title: "Pickup game", color: "#8fd3ff" },
  { id: "games", emoji: "🎮", label: "Games", title: "Game night", color: "#97e6b8" },
  { id: "night", emoji: "🪩", label: "Night out", title: "Night out", color: "#ffa6d6" },
  { id: "coffee", emoji: "☕", label: "Coffee", title: "Coffee", color: "#e6c8a8" },
  { id: "other", emoji: "🎉", label: "Other", title: "", color: "#f2e2ea" },
] as const;

export type KindId = (typeof KINDS)[number]["id"];

export const kindOf = (id: KindId) => KINDS.find((k) => k.id === id) ?? KINDS[6];

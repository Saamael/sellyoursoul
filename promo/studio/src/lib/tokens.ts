// The Felt Theatre palette (design/round-2/landing/assets/css/landing.css tokens).
export const C = {
  night: "#2a1b3d",
  nightDeep: "#1c1129",
  nightSoft: "#3e2b58",
  berry: "#5a2447",
  cream: "#fbf1e1",
  creamDeep: "#f0dfc2",
  coral: "#ef6a4c",
  coralInk: "#b8391d",
  amber: "#f6b544",
  mint: "#8fd6c0",
  lilacText: "#d8c8ea",
  mutedInk: "#5b4a6e",
  gravestone: "#b6a9c9",
  brass: "#c9a15a",
  thread: "#efe3cc",
} as const;

export const FPS = 24;

export const FONT_DISPLAY = "'Jolly Lodger', 'Nunito', cursive";
export const FONT_BODY = "'Nunito', system-ui, sans-serif";
export const FONT_MONO = "'Cascadia Mono', 'Consolas', ui-monospace, monospace";

export type Format = "v" | "h"; // v = 9:16 1080x1920, h = 16:9 1920x1080
export const SIZE: Record<Format, { w: number; h: number }> = {
  v: { w: 1080, h: 1920 },
  h: { w: 1920, h: 1080 },
};

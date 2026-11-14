import { staticFile } from "remotion";
import manifest from "../../public/cut/manifest.json";
import type { Eye } from "../components/Eyes";

export type CutName = keyof typeof manifest;
type Entry = { file: string; w: number; h: number; noeyes?: string; eyes?: Eye[] };

export function cut(name: CutName): Entry & { src: string; srcNoEyes?: string } {
  const e = manifest[name] as Entry;
  return { ...e, src: staticFile(e.file), srcNoEyes: e.noeyes ? staticFile(e.noeyes) : undefined };
}

export const SOULS = [
  { id: "soul-lightkeeper", name: "The Lightkeeper", trade: "Architectural visualisation", badge: "verified" },
  { id: "soul-bevel", name: "Bevel", trade: "Hard-surface 3D modelling", badge: "demo" },
  { id: "soul-funnel-keeper", name: "The Funnel Keeper", trade: "Growth marketing", badge: "demo" },
  { id: "soul-quiet-ledger", name: "Quiet Ledger", trade: "Freelance tax and invoicing", badge: "demo" },
  { id: "soul-easing", name: "Easing", trade: "Motion design", badge: "demo" },
  { id: "soul-golden-hour", name: "Golden Hour", trade: "Product photography", badge: "demo" },
  { id: "soul-root-cause", name: "Root Cause", trade: "Debugging and incident response", badge: "demo" },
  { id: "soul-mise-en-place", name: "Mise en Place", trade: "Restaurant kitchens and menu costing", badge: "demo" },
  { id: "soul-kerning", name: "Kerning", trade: "Type and brand identity", badge: "demo" },
  { id: "soul-low-end", name: "Low End", trade: "Music production and mixing", badge: "demo" },
  { id: "soul-green-thumb", name: "Green Thumb", trade: "Houseplants and small gardens", badge: "demo" },
  { id: "soul-grain", name: "Grain", trade: "Woodworking and furniture", badge: "demo" },
] as const;

export const animFrame = (clip: "skeleton-closet" | "skeleton-closet-exit" | "crystal-ball", i: number) =>
  staticFile(`anim/${clip}/frame-${String(i).padStart(3, "0")}.png`);

import React from "react";
import { Img, useCurrentFrame, useVideoConfig } from "remotion";
import { animFrame } from "../lib/assets";

/** Plays a master frame sequence at 12 fps. `seq` lists the 1-based frame numbers to show. */
export const StopMotion: React.FC<{
  clip: "skeleton-closet" | "skeleton-closet-exit" | "crystal-ball";
  seq: number[];
  from?: number; // composition frame where the clip starts
  rate?: number; // clip frames per second
  style?: React.CSSProperties;
  width: number;
  x: number;
  y: number; // bottom
  aspect: number; // h / w
  hold?: "last" | "first";
}> = ({ clip, seq, from = 0, rate = 12, style, width, x, y, aspect }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const local = Math.max(0, frame - from);
  const idx = Math.min(seq.length - 1, Math.floor((local / fps) * rate));
  const n = seq[Math.max(0, idx)];
  const h = width * aspect;
  return (
    <div style={{ position: "absolute", left: x - width / 2, top: y - h, width, height: h, ...style }}>
      <Img src={animFrame(clip, n)} style={{ width: "100%", height: "100%", display: "block" }} />
    </div>
  );
};

export const range = (a: number, b: number) => {
  const out: number[] = [];
  if (a <= b) for (let i = a; i <= b; i++) out.push(i);
  else for (let i = a; i >= b; i--) out.push(i);
  return out;
};

import React from "react";
import { AbsoluteFill, Img, random, staticFile, useCurrentFrame } from "remotion";
import { C } from "../lib/tokens";
import { onN } from "../lib/physics";

/** Film grain that boils at 12 fps (tiles cycled with random offsets). */
export const Grain: React.FC<{ opacity?: number; blend?: React.CSSProperties["mixBlendMode"] }> = ({ opacity = 0.16, blend = "overlay" }) => {
  const frame = onN(useCurrentFrame(), 2);
  const i = Math.floor(random("g" + frame) * 6);
  const ox = Math.floor(random("gx" + frame) * 512);
  const oy = Math.floor(random("gy" + frame) * 512);
  return (
    <AbsoluteFill
      style={{
        backgroundImage: `url(${staticFile(`tex/grain-${i}.png`)})`,
        backgroundPosition: `${ox}px ${oy}px`,
        backgroundSize: "512px 512px",
        mixBlendMode: blend,
        opacity,
        pointerEvents: "none",
      }}
    />
  );
};

/** A felt surface: a colour with fibre texture on top. */
export const Felt: React.FC<{
  color: string;
  strength?: number;
  which?: 0 | 1;
  style?: React.CSSProperties;
  offset?: [number, number];
  scale?: number;
}> = ({ color, strength = 0.55, which = 0, style, offset = [0, 0], scale = 1 }) => (
  <AbsoluteFill style={{ background: color, overflow: "hidden", ...style }}>
    <Img
      src={staticFile(`tex/felt-${which}.png`)}
      style={{
        position: "absolute",
        left: -200 + offset[0],
        top: -200 + offset[1],
        width: 2400 * scale,
        height: 2400 * scale,
        mixBlendMode: "soft-light",
        opacity: strength,
      }}
    />
  </AbsoluteFill>
);

/** Soft vignette and a warm or cool light pool. */
export const Vignette: React.FC<{ strength?: number; color?: string }> = ({ strength = 0.75, color = "10,4,20" }) => (
  <AbsoluteFill
    style={{
      background: `radial-gradient(ellipse 75% 70% at 50% 45%, rgba(${color},0) 40%, rgba(${color},${strength}) 100%)`,
      pointerEvents: "none",
    }}
  />
);

export const LightPool: React.FC<{ x: number; y: number; r: number; color?: string; opacity?: number }> = ({
  x,
  y,
  r,
  color = "246,181,68",
  opacity = 0.35,
}) => (
  <div
    style={{
      position: "absolute",
      left: x - r,
      top: y - r,
      width: r * 2,
      height: r * 2,
      borderRadius: "50%",
      background: `radial-gradient(closest-side, rgba(${color},${opacity}), rgba(${color},${opacity * 0.35}) 45%, rgba(${color},0))`,
      mixBlendMode: "screen",
      pointerEvents: "none",
    }}
  />
);

/** Lantern flicker 0..1 (layered sines, like the site). */
export const flicker = (frame: number, fps: number, seed = 0) => {
  const t = frame / fps + seed;
  const v = 0.5 * Math.sin(t * 2.2 * 6.283) + 0.3 * Math.sin(t * 7.3 * 6.283 + 1.3) + 0.2 * Math.sin(t * 13.1 * 6.283 + 2.1);
  return 0.82 + 0.1 * v + 0.05 * (random("fl" + Math.floor(t * 12)) - 0.5);
};

/** A stage spotlight cone from above (like the summon page). */
export const Spotlight: React.FC<{ x: number; top?: number; width: number; height: number; opacity?: number }> = ({
  x,
  top = 0,
  width,
  height,
  opacity = 0.16,
}) => (
  <div
    style={{
      position: "absolute",
      left: x - width / 2,
      top,
      width,
      height,
      background: `linear-gradient(to bottom, rgba(251,241,225,${opacity}), rgba(251,241,225,${opacity * 0.25}) 70%, rgba(251,241,225,0))`,
      clipPath: "polygon(42% 0, 58% 0, 100% 100%, 0 100%)",
      filter: "blur(6px)",
      mixBlendMode: "screen",
      pointerEvents: "none",
    }}
  />
);

/** Night backdrop: plum felt with a soft glow and vignette. */
export const NightBackdrop: React.FC<{ glowX?: number; glowY?: number; glow?: number }> = ({ glowX = 0.5, glowY = 0.42, glow = 0.5 }) => (
  <>
    <Felt color={C.night} strength={0.7} />
    <AbsoluteFill
      style={{
        background: `radial-gradient(ellipse 60% 45% at ${glowX * 100}% ${glowY * 100}%, rgba(92,62,128,${glow}) 0%, rgba(62,43,88,${glow * 0.5}) 40%, rgba(28,17,41,0) 75%)`,
      }}
    />
  </>
);

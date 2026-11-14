import React from "react";
import { Img, useCurrentFrame, useVideoConfig } from "remotion";
import { cut, type CutName } from "../lib/assets";
import { blinkAt, onN } from "../lib/physics";
import { Eyes } from "./Eyes";

export type PuppetProps = {
  name: CutName;
  /** centre x, bottom y of the art box, in composition px */
  x: number;
  y: number;
  /** rendered width of the art box in px */
  width: number;
  rotate?: number; // degrees
  /** rotation origin as fractions of the art box (default: top centre, where a thread would tie on) */
  origin?: [number, number];
  gx?: number;
  gy?: number;
  blink?: number; // override blink 0..1
  blinkSeed?: string;
  squint?: number;
  breathe?: number; // amplitude as a fraction (0.012 = 1.2%)
  float?: number; // px amplitude of the slow float
  floatPeriod?: number; // seconds
  step?: number; // stop-motion stepping (frames held); 1 = smooth
  opacity?: number;
  flip?: boolean;
  shadow?: boolean | number; // floor shadow strength
  filter?: string;
  glint?: number;
  scaleX?: number;
  scaleY?: number;
  style?: React.CSSProperties;
  children?: React.ReactNode; // drawn inside the art box (above the art)
  showEyes?: boolean; // use the eyeless render plus code eyes (default true when available)
};

export const Puppet: React.FC<PuppetProps> = (p) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const a = cut(p.name);
  const step = p.step ?? 2;
  const f = onN(frame, step);
  const t = f / fps;
  const h = (p.width * a.h) / a.w;
  const breathe = p.breathe ?? 0.012;
  const fp = p.floatPeriod ?? 4.4;
  const seed = p.blinkSeed ?? p.name;
  const phase = (seed.length * 0.73) % (Math.PI * 2);
  const breath = 1 + breathe * Math.sin((t * Math.PI * 2) / 3.4 + phase);
  const floatY = (p.float ?? 0) * Math.sin((t * Math.PI * 2) / fp + phase);
  const useEyes = (p.showEyes ?? true) && !!a.eyes && !!a.srcNoEyes;
  const blink = p.blink ?? blinkAt(f, fps, seed);
  const [ox, oy] = p.origin ?? [0.5, 0.06];
  const sx = (p.scaleX ?? 1) * (p.flip ? -1 : 1) * (2 - breath);
  const sy = (p.scaleY ?? 1) * breath;
  const shadowK = typeof p.shadow === "number" ? p.shadow : p.shadow ? 1 : 0;
  const lift = Math.max(0, -floatY);
  return (
    <>
      {shadowK > 0 && (
        <div
          style={{
            position: "absolute",
            left: p.x - p.width * 0.36,
            top: p.y - h * 0.035,
            width: p.width * 0.72,
            height: h * 0.07,
            borderRadius: "50%",
            background: "radial-gradient(closest-side, rgba(10,4,18,0.55), rgba(10,4,18,0))",
            opacity: shadowK * (1 - Math.min(0.6, lift / (h * 0.25))) * (p.opacity ?? 1),
            transform: `scale(${1 - Math.min(0.3, lift / (h * 0.4))})`,
            filter: "blur(4px)",
          }}
        />
      )}
      <div
        style={{
          position: "absolute",
          left: p.x - p.width / 2,
          top: p.y - h + floatY,
          width: p.width,
          height: h,
          transformOrigin: `${ox * 100}% ${oy * 100}%`,
          transform: `rotate(${p.rotate ?? 0}deg) scale(${sx}, ${sy})`,
          opacity: p.opacity ?? 1,
          filter: p.filter,
          ...p.style,
        }}
      >
        <Img src={useEyes ? a.srcNoEyes! : a.src} style={{ width: "100%", height: "100%", display: "block" }} />
        {useEyes && (
          <div style={{ position: "absolute", inset: 0 }}>
            <Eyes
              id={`e-${p.name}-${seed}`}
              eyes={a.eyes!}
              w={a.w}
              h={a.h}
              gx={(p.flip ? -1 : 1) * (p.gx ?? 0)}
              gy={p.gy ?? 0}
              blink={blink}
              squint={p.squint}
              glint={p.glint}
            />
          </div>
        )}
        {p.children}
      </div>
    </>
  );
};

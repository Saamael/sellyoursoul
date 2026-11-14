import React from "react";
import { random, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { onN, springTrack } from "../lib/physics";
import { C, FONT_DISPLAY } from "../lib/tokens";

export type Mode = "drop" | "pop" | "hang" | "none";

/**
 * A headline set in Jolly Lodger as felt cut-out letters.
 * - drop: letters fall from above and land with a felt squash, on twos.
 * - pop: letters scale up with the patch squish curve.
 * - hang: the whole line is lowered on two threads and swings to rest.
 * Words in `accent` (by index) are set in the accent colour.
 */
export const FeltType: React.FC<{
  text: string;
  size: number;
  at?: number; // start frame
  mode?: Mode;
  color?: string;
  accent?: { words: number[]; color: string };
  stagger?: number; // frames between letters
  style?: React.CSSProperties;
  align?: "left" | "center" | "right";
  out?: number; // frame at which the line leaves (letters fall away)
  step?: number;
  maxWidth?: number;
  lineHeight?: number;
  seed?: string;
  texture?: boolean;
}> = ({
  text,
  size,
  at = 0,
  mode = "drop",
  color = C.cream,
  accent,
  stagger = 1.2,
  style,
  align = "left",
  out,
  step = 2,
  maxWidth,
  lineHeight = 1.0,
  seed = text,
  texture = true,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const f = onN(frame, step);
  const words = text.split(" ");
  let li = 0;
  const totalLetters = text.replace(/ /g, "").length;
  const dur = 40;
  return (
    <div
      style={{
        fontFamily: FONT_DISPLAY,
        fontSize: size,
        lineHeight,
        textAlign: align,
        maxWidth,
        ...style,
      }}
    >
      {words.map((w, wi) => {
        const wColor = accent?.words.includes(wi) ? accent.color : color;
        return (
          <span key={wi} style={{ display: "inline-block", whiteSpace: "nowrap", marginRight: wi < words.length - 1 ? size * 0.22 : 0 }}>
            {[...w].map((ch, ci) => {
              const i = li++;
              const start = at + i * stagger;
              const local = f - start;
              let ty = 0,
                rot = 0,
                sx = 1,
                sy = 1,
                op = 1;
              const r1 = random(seed + i) - 0.5;
              const restRot = r1 * 5; // hand-cut letters never sit perfectly straight
              if (mode === "drop") {
                if (local < 0) {
                  op = 0;
                } else {
                  const tr = springTrack({ frames: dur, fps, from: -size * 1.4, to: 0, period: 0.42, damping: 0.42 });
                  const k = Math.min(dur - 1, local);
                  ty = tr[k];
                  const vel = k > 0 ? tr[k] - tr[k - 1] : 0;
                  // squash on landing: when moving up after the first contact
                  const land = Math.max(0, Math.min(1, -vel / (size * 0.08)));
                  sx = 1 + 0.12 * land;
                  sy = 1 - 0.16 * land;
                  rot = restRot + r1 * 18 * Math.max(0, 1 - local / 10);
                  op = Math.min(1, local / 2 + 0.3);
                }
              } else if (mode === "pop") {
                if (local < 0) op = 0;
                else {
                  const tr = springTrack({ frames: dur, fps, from: 0, to: 1, period: 0.38, damping: 0.38 });
                  const s = tr[Math.min(dur - 1, local)];
                  sx = s;
                  sy = s;
                  rot = restRot;
                }
              } else {
                rot = restRot;
              }
              if (out !== undefined && f >= out + i * 0.6) {
                const lo = f - (out + i * 0.6);
                ty += lo * lo * size * 0.012;
                rot += r1 * lo * 3;
                op *= Math.max(0, 1 - lo / 14);
              }
              return (
                <span
                  key={ci}
                  style={{
                    display: "inline-block",
                    color: wColor,
                    transform: `translateY(${ty}px) rotate(${rot}deg) scale(${sx}, ${sy})`,
                    transformOrigin: "50% 90%",
                    opacity: op,
                    position: "relative",
                    filter: `drop-shadow(0 ${size * 0.035}px 0 rgba(10,4,20,.35)) drop-shadow(0 ${size * 0.07}px ${size * 0.08}px rgba(10,4,20,.3))`,
                  }}
                >
                  {texture ? (
                    <span
                      style={{
                        backgroundImage: `url(${staticFile("tex/felt-0.png")}), linear-gradient(${wColor}, ${wColor})`,
                        backgroundBlendMode: "soft-light",
                        backgroundSize: `${size * 6}px, 100%`,
                        backgroundPosition: `${(i * 137) % 900}px ${(i * 71) % 900}px, 0 0`,
                        WebkitBackgroundClip: "text",
                        backgroundClip: "text",
                        color: "transparent",
                      }}
                    >
                      {ch}
                    </span>
                  ) : (
                    ch
                  )}
                </span>
              );
            })}
          </span>
        );
      })}
    </div>
  );
};

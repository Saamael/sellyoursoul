import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { onN, pendulum } from "../lib/physics";
import { C } from "../lib/tokens";

/**
 * The Summon: the series' signature move. Something drops in on its thread from above the frame,
 * stops dead (squash, overshoot), the thread twangs, then it settles into a gentle pendulum sway.
 *  - frames 0-4 on ones: falling, speeding up; frame 4 is a stretched smear
 *  - frame 5: the thread snaps taut, 3% overshoot, squash 104 x 94
 *  - frames 5-16: the thread vibrates (two bowed positions on ones, decaying)
 *  - after that: the pendulum on twos
 * Children are laid out with their top-centre (tie point) at the end of the thread.
 */
export const Summon: React.FC<{
  at: number;
  x: number; // pivot x (thread top), composition px
  y?: number; // pivot y (thread top); default above the frame
  length: number; // thread length at rest, px
  w: number;
  h: number; // child box
  tie?: [number, number];
  threadColor?: string;
  threadWidth?: number;
  swing?: number; // initial swing (radians) after the stop
  period?: number;
  exitAt?: number; // hoisted out (rises back up) from this frame
  children: React.ReactNode;
  showThread?: boolean;
  seed?: string;
  fall?: number; // frames of the fall (default 5)
}> = ({
  at,
  x,
  y = -40,
  length,
  w,
  h,
  tie = [0.5, 0.03],
  threadColor = C.thread,
  threadWidth = 3,
  swing = 0.05,
  period = 1.8,
  exitAt,
  children,
  showThread = true,
  seed = "s",
  fall = 5,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames, height } = useVideoConfig();
  const local = frame - at;
  if (local < 0) return null;
  // vertical offset of the tie point relative to rest
  const startOff = -(length + h + 80 - y); // fully above the top edge
  let dy = 0;
  let sx = 1;
  let sy = 1;
  let twang = 0;
  if (local < fall) {
    const k = (local + 1) / fall; // 0..1 accelerating
    dy = startOff * (1 - k * k);
    if (local === fall - 1) {
      sx = 0.93;
      sy = 1.1;
    }
  } else {
    const l = local - fall;
    // overshoot then settle (stepped on twos after the first 3 frames)
    const ls = l < 3 ? l : onN(l, 2);
    dy = length * 0.03 * Math.exp(-ls / 3) * Math.cos(ls * 0.9);
    const sq = Math.exp(-ls / 2.5);
    sx = 1 + 0.04 * sq;
    sy = 1 - 0.06 * sq;
    if (l < 12) twang = (l % 2 === 0 ? 1 : -1) * 6 * Math.exp(-l / 5);
  }
  // pendulum after the stop
  const th = pendulum({ frames: durationInFrames, fps, period, damping: 0.1, theta0: swing, wind: 0.015, seed });
  const pf = Math.max(0, local - fall);
  const theta = local >= fall ? th[Math.min(th.length - 1, onN(pf, 2))] : 0;
  // hoist out
  if (exitAt !== undefined && frame >= exitAt) {
    const e = frame - exitAt;
    dy -= e * e * 2.2;
  }
  const L = length + dy;
  const deg = (-theta * 180) / Math.PI;
  const threadTop = Math.min(y, 0) - 2000;
  const thLen = L - threadTop + y;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: 0, height: 0, transform: `rotate(${deg}deg)`, transformOrigin: "0 0" }}>
      {showThread && (
        <svg
          style={{ position: "absolute", left: -20, top: threadTop - y, overflow: "visible" }}
          width={40}
          height={thLen + h * tie[1] + 4}
        >
          <path
            d={`M 20 0 Q ${20 + twang} ${(thLen + h * tie[1]) / 2} 20 ${thLen + h * tie[1] + 2}`}
            stroke={threadColor}
            strokeWidth={threadWidth}
            fill="none"
            strokeLinecap="round"
            opacity={0.9}
          />
        </svg>
      )}
      <div
        style={{
          position: "absolute",
          left: -w * tie[0],
          top: L,
          width: w,
          height: h,
          transformOrigin: `${tie[0] * 100}% ${tie[1] * 100}%`,
          transform: `scale(${sx}, ${sy})`,
        }}
      >
        {children}
      </div>
    </div>
  );
};

/** Frames at which a Summon lands (for syncing plucks). */
export const summonImpact = (at: number, fall = 5) => at + fall;

import React from "react";
import { C } from "../lib/tokens";

/**
 * Something hanging on a thread from a pivot. The whole rig rotates by `theta` (radians)
 * around the pivot; children are placed with their top-centre at the end of the thread.
 * Use with physics.pendulum() for the angle.
 */
export const Hang: React.FC<{
  x: number;
  y: number; // pivot
  length: number; // thread length in px
  theta?: number;
  threadWidth?: number;
  threadColor?: string;
  knot?: boolean;
  children?: React.ReactNode;
  childWidth: number;
  childHeight: number;
  /** where on the child the thread ties, as a fraction of its width/height */
  tie?: [number, number];
  ring?: boolean; // a brass ring at the pivot
  /** extra rotation of the body relative to the thread (plush flop) */
  flop?: number;
  opacity?: number;
}> = ({
  x,
  y,
  length,
  theta = 0,
  threadWidth = 3,
  threadColor = C.thread,
  knot = true,
  children,
  childWidth,
  childHeight,
  tie = [0.5, 0.04],
  ring = false,
  flop = 0,
  opacity = 1,
}) => {
  const deg = (-theta * 180) / Math.PI;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 0,
        height: 0,
        transform: `rotate(${deg}deg)`,
        transformOrigin: "0 0",
        opacity,
      }}
    >
      {ring && (
        <div
          style={{
            position: "absolute",
            left: -threadWidth * 4,
            top: -threadWidth * 4,
            width: threadWidth * 8,
            height: threadWidth * 8,
            borderRadius: "50%",
            border: `${threadWidth * 1.6}px solid ${C.brass}`,
            boxShadow: "0 2px 3px rgba(0,0,0,.35), inset 0 1px 1px rgba(255,240,200,.5)",
          }}
        />
      )}
      <div
        style={{
          position: "absolute",
          left: -threadWidth / 2,
          top: 0,
          width: threadWidth,
          height: length + childHeight * tie[1] + 2,
          background: `linear-gradient(to right, rgba(0,0,0,.15), ${threadColor} 35%, ${threadColor} 65%, rgba(0,0,0,.25))`,
          borderRadius: threadWidth,
          boxShadow: "1px 0 2px rgba(0,0,0,.25)",
        }}
      />
      {knot && (
        <div
          style={{
            position: "absolute",
            left: -threadWidth * 1.6,
            top: length + childHeight * tie[1] - threadWidth * 1.6,
            width: threadWidth * 3.2,
            height: threadWidth * 3.2,
            borderRadius: "50%",
            background: threadColor,
            boxShadow: "0 1px 2px rgba(0,0,0,.35)",
            zIndex: 2,
          }}
        />
      )}
      <div
        style={{
          position: "absolute",
          left: -childWidth * tie[0],
          top: length,
          width: childWidth,
          height: childHeight,
          transformOrigin: `${tie[0] * 100}% ${tie[1] * 100}%`,
          transform: `rotate(${(-flop * 180) / Math.PI}deg)`,
        }}
      >
        {children}
      </div>
    </div>
  );
};

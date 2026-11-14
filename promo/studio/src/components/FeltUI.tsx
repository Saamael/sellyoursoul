import React from "react";
import { staticFile } from "remotion";
import { C, FONT_BODY, FONT_DISPLAY } from "../lib/tokens";

// Recreations of the site's felt components (felt.css): hand-cut corners, stitched edges,
// felt patches, sticker badges. Sizes are in composition px; `s` scales everything.

export const R_FELT = "20px 26px 18px 24px";
const scaleRadius = (s: number) => `${20 * s}px ${26 * s}px ${18 * s}px ${24 * s}px`;

export const FeltPanel: React.FC<{
  s?: number;
  tone?: "cream" | "night" | "night-soft" | "cream-deep";
  style?: React.CSSProperties;
  children?: React.ReactNode;
  stitch?: boolean;
}> = ({ s = 1, tone = "cream", style, children, stitch = true }) => {
  const bg = tone === "cream" ? C.cream : tone === "cream-deep" ? C.creamDeep : tone === "night" ? C.night : C.nightSoft;
  const stitchColor = tone.startsWith("cream") ? "rgba(91,74,110,.45)" : "rgba(246,181,68,.55)";
  return (
    <div
      style={{
        position: "relative",
        background: bg,
        borderRadius: scaleRadius(s),
        boxShadow: `0 ${6 * s}px 0 rgba(0,0,0,.18), 0 ${18 * s}px ${36 * s}px rgba(10,4,20,.45)`,
        color: tone.startsWith("cream") ? C.night : C.cream,
        ...style,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: scaleRadius(s),
          backgroundImage: `url(${staticFile("tex/felt-1.png")})`,
          backgroundSize: `${1200 * s}px`,
          mixBlendMode: "soft-light",
          opacity: 0.6,
          pointerEvents: "none",
        }}
      />
      {stitch && (
        <div
          style={{
            position: "absolute",
            inset: 9 * s,
            borderRadius: scaleRadius(s * 0.8),
            border: `${2.4 * s}px dashed ${stitchColor}`,
            pointerEvents: "none",
          }}
        />
      )}
      <div style={{ position: "relative" }}>{children}</div>
    </div>
  );
};

/** The felt patch button. `press` 0..1 squashes it (105% x 86%, down 5px). */
export const Patch: React.FC<{
  label: string;
  s?: number;
  tone?: "coral" | "cream" | "ink";
  press?: number;
  tilt?: number;
  style?: React.CSSProperties;
}> = ({ label, s = 1, tone = "coral", press = 0, tilt = -2, style }) => {
  const bg = tone === "coral" ? C.coral : tone === "cream" ? C.cream : C.night;
  const fg = tone === "ink" ? C.cream : C.night;
  const edge = tone === "coral" ? "#a8402a" : tone === "cream" ? "#cdb894" : "#120a1c";
  return (
    <div
      style={{
        display: "inline-block",
        position: "relative",
        padding: `${16 * s}px ${30 * s}px ${18 * s}px`,
        background: bg,
        color: fg,
        borderRadius: scaleRadius(s * 0.9),
        fontFamily: FONT_DISPLAY,
        fontSize: 40 * s,
        lineHeight: 1,
        transform: `rotate(${tilt}deg) translateY(${5 * s * press}px) scale(${1 + 0.05 * press}, ${1 - 0.14 * press})`,
        boxShadow: `0 ${(7 - 5 * press) * s}px 0 ${edge}, 0 ${(16 - 8 * press) * s}px ${24 * s}px rgba(10,4,20,.4)`,
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 7 * s,
          borderRadius: scaleRadius(s * 0.7),
          border: `${2.4 * s}px dashed ${tone === "ink" ? "rgba(251,241,225,.55)" : "rgba(42,27,61,.45)"}`,
        }}
      />
      <span style={{ position: "relative" }}>{label}</span>
    </div>
  );
};

export const Badge: React.FC<{ kind: "verified" | "demo" | "unverified"; s?: number; style?: React.CSSProperties }> = ({ kind, s = 1, style }) => {
  const map = {
    verified: { bg: C.mint, fg: "#163f34", label: "Verified" },
    demo: { bg: C.amber, fg: "#3d2406", label: "Demo soul" },
    unverified: { bg: C.cream, fg: C.night, label: "Unverified" },
  }[kind];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6 * s,
        padding: `${4 * s}px ${12 * s}px`,
        borderRadius: 999,
        background: map.bg,
        color: map.fg,
        fontFamily: FONT_BODY,
        fontWeight: 800,
        fontSize: 18 * s,
        transform: "rotate(-2deg)",
        boxShadow: `0 ${2 * s}px 0 rgba(0,0,0,.2)`,
        border: kind === "unverified" ? `${2 * s}px solid ${C.night}` : undefined,
        ...style,
      }}
    >
      <span style={{ width: 8 * s, height: 8 * s, borderRadius: 9, background: map.fg, opacity: 0.8 }} />
      {map.label}
    </span>
  );
};

/** Jolly Lodger headline with a felt cut-out look. */
export const Headline: React.FC<{
  children: React.ReactNode;
  size: number;
  color?: string;
  style?: React.CSSProperties;
  shadow?: boolean;
}> = ({ children, size, color = C.cream, style, shadow = true }) => (
  <div
    style={{
      fontFamily: FONT_DISPLAY,
      fontSize: size,
      lineHeight: 0.98,
      color,
      filter: shadow ? `drop-shadow(0 ${size * 0.04}px 0 rgba(10,4,20,.35)) drop-shadow(0 ${size * 0.08}px ${size * 0.12}px rgba(10,4,20,.35))` : undefined,
      ...style,
    }}
  >
    {children}
  </div>
);

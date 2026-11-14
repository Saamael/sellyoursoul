import React from "react";

export type Eye = { cx: number; cy: number; rx: number; ry: number; rot: number };

// Glossy black bead eyes, drawn the same way as felt.js EyeRig on the site, in SVG.
// Coordinates are fractions of the image; w/h are the image size in px (viewBox units).
export const Eyes: React.FC<{
  eyes: Eye[];
  w: number;
  h: number;
  gx?: number; // gaze -1..1 (right +)
  gy?: number; // gaze -1..1 (down +)
  blink?: number; // 0 open .. 1 shut
  id: string;
  glint?: number; // lantern glint strength 0..1
  squint?: number; // 0..1 happy squint: eyes become arcs (closed upward)
}> = ({ eyes, w, h, gx = 0, gy = 0, blink = 0, id, glint = 0.75, squint = 0 }) => {
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width="100%"
      height="100%"
      style={{ position: "absolute", inset: 0, overflow: "visible", pointerEvents: "none" }}
    >
      <defs>
        <radialGradient id={`${id}-sh`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0.37" stopColor="rgb(70,40,25)" stopOpacity={0.42} />
          <stop offset="1" stopColor="rgb(70,40,25)" stopOpacity={0} />
        </radialGradient>
        <radialGradient id={`${id}-bead`} cx="0.375" cy="0.35" r="0.62" fx="0.375" fy="0.35">
          <stop offset="0" stopColor="#3d2c2c" />
          <stop offset="0.55" stopColor="#0e080a" />
          <stop offset="0.86" stopColor="#120a0a" />
          <stop offset="1" stopColor="#4a2f1e" />
        </radialGradient>
        <radialGradient id={`${id}-hl`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="rgb(255,250,240)" stopOpacity={0.95} />
          <stop offset="0.6" stopColor="rgb(255,245,230)" stopOpacity={0.55} />
          <stop offset="1" stopColor="rgb(255,245,230)" stopOpacity={0} />
        </radialGradient>
      </defs>
      {eyes.map((e, i) => {
        const rx = e.rx * w;
        const ry = e.ry * h;
        const ox = gx * rx * 0.24;
        const oy = gy * ry * 0.18;
        const b = Math.max(blink, 0);
        const lid = Math.min(1, Math.max(0, (b - 0.55) / 0.45));
        const sq = Math.min(1, Math.max(0, squint));
        return (
          <g key={i} transform={`translate(${e.cx * w} ${e.cy * h}) rotate(${e.rot})`}>
            {/* sunken shadow around the bead */}
            <ellipse
              cx={ox * 0.5 + rx * 0.06}
              cy={oy * 0.5 + ry * 0.08}
              rx={rx * 1.35}
              ry={ry * 1.35}
              fill={`url(#${id}-sh)`}
              opacity={1 - 0.85 * Math.max(lid, sq)}
            />
            {lid < 1 && sq < 1 && (
              <g opacity={(1 - lid) * (1 - sq)} transform={`translate(${ox} ${oy + ry * 0.3 * b}) scale(1 ${Math.max(0.06, 1 - b)})`}>
                <ellipse cx={0} cy={0} rx={rx} ry={ry} fill={`url(#${id}-bead)`} />
                <ellipse
                  cx={-rx * 0.34 - gx * rx * 0.1}
                  cy={-ry * 0.48 - gy * ry * 0.06}
                  rx={rx * 0.2}
                  ry={ry * 0.2}
                  fill={`url(#${id}-hl)`}
                  transform={`rotate(-28 ${-rx * 0.34 - gx * rx * 0.1} ${-ry * 0.48 - gy * ry * 0.06})`}
                />
                <ellipse
                  cx={-rx * 0.42}
                  cy={ry * 0.62}
                  rx={rx * 0.09}
                  ry={ry * 0.05}
                  fill={`rgba(255,190,110,${0.75 * glint})`}
                  transform={`rotate(-34 ${-rx * 0.42} ${ry * 0.62})`}
                />
              </g>
            )}
            {lid > 0 && (
              <path
                d={`M ${-rx + ox} ${ry * 0.28 + oy} Q ${ox} ${ry * 0.62 + oy} ${rx + ox} ${ry * 0.28 + oy}`}
                stroke="#1a0f12"
                strokeWidth={rx * 0.3}
                strokeLinecap="round"
                fill="none"
                opacity={lid}
              />
            )}
            {sq > 0 && (
              <path
                d={`M ${-rx * 0.95 + ox} ${ry * 0.15 + oy} Q ${ox} ${-ry * 0.55 + oy} ${rx * 0.95 + ox} ${ry * 0.15 + oy}`}
                stroke="#1a0f12"
                strokeWidth={rx * 0.32}
                strokeLinecap="round"
                fill="none"
                opacity={sq}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
};

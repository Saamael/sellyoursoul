import React from "react";
import { AbsoluteFill, Audio, Img, Sequence, interpolate, random, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Felt, Grain, Vignette, flicker } from "../components/Atmos";
import { onN, pendulum, springTrack } from "../lib/physics";
import { C, FONT_BODY, FONT_DISPLAY, FONT_MONO } from "../lib/tokens";

// ---------------------------------------------------------------- audio

/** A sound effect at frame `at`. `trim` skips that many frames of the file's start. */
export const Sfx: React.FC<{ src: string; at: number; volume?: number; dur?: number; rate?: number; trim?: number }> = ({ src, at, volume = 1, dur = 72, rate = 1, trim = 0 }) => (
  <Sequence from={Math.max(0, Math.round(at))} durationInFrames={dur} layout="none">
    <Audio src={staticFile(`audio/${src}`)} volume={volume} playbackRate={rate} trimBefore={trim > 0 ? trim : undefined} />
  </Sequence>
);

export const Music: React.FC<{ src: string; from?: number; volume?: number; fadeIn?: number; fadeOutAt?: number; fadeOut?: number; duck?: Array<[number, number]> }> = ({
  src,
  from = 0,
  volume = 0.55,
  fadeIn = 6,
  fadeOutAt,
  fadeOut = 18,
  duck = [],
}) => {
  const { durationInFrames } = useVideoConfig();
  const end = fadeOutAt ?? durationInFrames - fadeOut;
  return (
    <Sequence from={from} layout="none">
      <Audio
        src={staticFile(`audio/${src}`)}
        volume={(f) => {
          const t = f + from;
          let v = volume * interpolate(f, [0, fadeIn], [0, 1], { extrapolateRight: "clamp" });
          v *= interpolate(t, [end, end + fadeOut], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          for (const [a, b] of duck) v *= interpolate(t, [a - 4, a, b, b + 6], [1, 0.35, 0.35, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          return v;
        }}
      />
    </Sequence>
  );
};

// ---------------------------------------------------------------- backdrops

export const Backdrop: React.FC<{
  tone: "night" | "cream";
  spot?: { x: number; w: number; h: number; opacity?: number };
  pool?: { x: number; y: number; rx: number; ry: number; opacity?: number };
  floorY?: number; // a felt floor from this y down
  glow?: { x: number; y: number };
}> = ({ tone, spot, pool, floorY, glow }) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const fl = flicker(frame, fps, 3);
  const night = tone === "night";
  return (
    <AbsoluteFill>
      <Felt color={night ? C.night : C.cream} strength={night ? 0.75 : 0.55} which={night ? 0 : 1} />
      <AbsoluteFill
        style={{
          background: night
            ? `radial-gradient(ellipse 70% 55% at ${(glow?.x ?? 0.5) * 100}% ${(glow?.y ?? 0.42) * 100}%, rgba(96,64,134,.55) 0%, rgba(62,43,88,.28) 45%, rgba(28,17,41,0) 78%)`
            : `radial-gradient(ellipse 80% 65% at ${(glow?.x ?? 0.35) * 100}% ${(glow?.y ?? 0.4) * 100}%, rgba(255,236,200,.55) 0%, rgba(251,241,225,0) 70%)`,
        }}
      />
      {floorY !== undefined && (
        <div style={{ position: "absolute", left: 0, right: 0, top: floorY, bottom: 0, overflow: "hidden" }}>
          <Felt color={night ? C.nightDeep : C.creamDeep} strength={0.7} which={1} />
          <AbsoluteFill
            style={{
              background: night
                ? "linear-gradient(rgba(10,4,20,.0), rgba(10,4,20,.45))"
                : "linear-gradient(rgba(120,90,60,.10), rgba(120,90,60,.28))",
            }}
          />
          <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 3, background: night ? "rgba(246,181,68,.12)" : "rgba(91,74,110,.18)" }} />
        </div>
      )}
      {spot && (
        <div
          style={{
            position: "absolute",
            left: spot.x - spot.w / 2,
            top: -40,
            width: spot.w,
            height: spot.h,
            background: night
              ? `linear-gradient(to bottom, rgba(255,214,140,${(spot.opacity ?? 0.16) * fl}), rgba(255,214,140,${(spot.opacity ?? 0.16) * 0.25 * fl}) 75%, rgba(255,214,140,0))`
              : `linear-gradient(to bottom, rgba(255,240,210,${spot.opacity ?? 0.3}), rgba(255,240,210,0))`,
            clipPath: "polygon(43% 0, 57% 0, 100% 100%, 0 100%)",
            filter: "blur(8px)",
            mixBlendMode: "screen",
          }}
        />
      )}
      {pool && (
        <div
          style={{
            position: "absolute",
            left: pool.x - pool.rx,
            top: pool.y - pool.ry,
            width: pool.rx * 2,
            height: pool.ry * 2,
            borderRadius: "50%",
            background: `radial-gradient(closest-side, rgba(255,214,140,${(pool.opacity ?? 0.3) * fl}), rgba(255,214,140,0))`,
            mixBlendMode: "screen",
          }}
        />
      )}
      {width > height ? null : null}
    </AbsoluteFill>
  );
};

export const Finish: React.FC<{ vignette?: number; grain?: number; tone?: "night" | "cream" }> = ({ vignette = 0.62, grain = 0.15, tone = "night" }) => (
  <>
    <Vignette strength={vignette} color={tone === "night" ? "10,4,20" : "60,40,30"} />
    <Grain opacity={grain} />
  </>
);

// ---------------------------------------------------------------- felt pieces

const r4 = (s: number) => `${18 * s}px ${24 * s}px ${16 * s}px ${22 * s}px`;

const TONES = {
  cream: { bg: C.cream, fg: C.night, edge: "#cdb38c", stitch: "rgba(42,27,61,.28)" },
  amber: { bg: C.amber, fg: "#3d2406", edge: "#b8822a", stitch: "rgba(61,36,6,.35)" },
  coral: { bg: C.coral, fg: C.night, edge: "#a8402a", stitch: "rgba(42,27,61,.35)" },
  mint: { bg: C.mint, fg: "#163f34", edge: "#5fa58f", stitch: "rgba(22,63,52,.35)" },
  night: { bg: C.nightSoft, fg: C.cream, edge: "#1c1129", stitch: "rgba(246,181,68,.45)" },
} as const;
export type Tone = keyof typeof TONES;

/** A felt tag with a brass eyelet at the top centre (where its thread ties on). */
export const FeltTag: React.FC<{
  w: number;
  tone?: Tone;
  children: React.ReactNode;
  s?: number;
  pad?: number;
  eyelet?: boolean;
  style?: React.CSSProperties;
}> = ({ w, tone = "cream", children, s = 1, pad = 22, eyelet = true, style }) => {
  const t = TONES[tone];
  return (
    <div
      style={{
        position: "relative",
        width: w,
        padding: `${pad * s * 1.25}px ${pad * s}px ${pad * s}px`,
        background: t.bg,
        color: t.fg,
        borderRadius: r4(s),
        boxShadow: `0 ${6 * s}px 0 ${t.edge}, 0 ${16 * s}px ${30 * s}px rgba(10,4,20,.45)`,
        textAlign: "center",
        boxSizing: "border-box",
        ...style,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: r4(s),
          backgroundImage: `url(${staticFile("tex/felt-1.png")})`,
          backgroundSize: `${900 * s}px`,
          mixBlendMode: "soft-light",
          opacity: 0.7,
        }}
      />
      <div style={{ position: "absolute", inset: 8 * s, borderRadius: r4(s * 0.75), border: `${2.4 * s}px dashed ${t.stitch}` }} />
      {eyelet && (
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: 7 * s,
            width: 18 * s,
            height: 18 * s,
            marginLeft: -9 * s,
            borderRadius: "50%",
            border: `${4 * s}px solid ${C.brass}`,
            background: "rgba(20,10,20,.6)",
            boxSizing: "border-box",
            boxShadow: `inset 0 ${1 * s}px ${1 * s}px rgba(255,240,200,.6)`,
          }}
        />
      )}
      <div style={{ position: "relative" }}>{children}</div>
    </div>
  );
};

export const TagText: React.FC<{ text: string; size: number; font?: "display" | "body" | "mono"; color?: string; weight?: number }> = ({
  text,
  size,
  font = "display",
  color,
  weight = 800,
}) => (
  <div
    style={{
      fontFamily: font === "display" ? FONT_DISPLAY : font === "mono" ? FONT_MONO : FONT_BODY,
      fontWeight: font === "display" ? 400 : font === "mono" ? 700 : weight,
      fontSize: size,
      lineHeight: font === "display" ? 1.02 : 1.2,
      color,
      letterSpacing: font === "mono" ? "-0.02em" : undefined,
    }}
  >
    {text}
  </div>
);

/**
 * Hang a child on one or two threads from above the frame, with the Summon arrival:
 * a fast fall (frames 0..fall-1 on ones, last one stretched), a dead stop with squash and
 * overshoot, a twanging thread, then a slow pendulum. `pivot` is where the threads start.
 */
export const Hung: React.FC<{
  at: number;
  x: number;
  y: number; // top-left of the child box at rest
  w: number;
  h: number;
  threads?: 1 | 2;
  threadTop?: number;
  swing?: number;
  period?: number;
  seed?: string;
  fall?: number;
  exitAt?: number;
  freezeAt?: number; // hold the swing angle from this frame
  unfreezeAt?: number;
  kickAt?: number[]; // extra pushes
  children: React.ReactNode;
  threadColor?: string;
  hideThreads?: boolean;
  z?: number;
  dropFrom?: number; // start this many px above rest (default: from above the frame)
  bounce?: boolean; // land on something: bounce up instead of stretching down
  yOffset?: number; // extra vertical offset this frame (e.g. riding a squashed head)
}> = ({ at, x, y, w, h, threads = 1, threadTop = -60, swing = 0.04, period = 1.7, seed = "h", fall = 5, exitAt, freezeAt, unfreezeAt, kickAt = [], children, threadColor = "rgba(239,227,204,.85)", hideThreads, z, dropFrom, bounce, yOffset = 0 }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames, height } = useVideoConfig();
  const local = frame - at;
  if (local < 0) return null;
  const L = y - threadTop; // thread length to the top of the child
  let dy = yOffset,
    sx = 1,
    sy = 1,
    tw = 0;
  if (local < fall) {
    const k = (local + 1) / fall;
    dy += -(dropFrom ?? y + h + 120) * (1 - k * k);
    if (local === fall - 1) {
      sx = 0.94;
      sy = 1.08;
    }
  } else {
    const l = local - fall;
    const ls = l < 3 ? l : onN(l, 2);
    if (bounce) {
      dy += -Math.min(48, h * 0.28) * Math.abs(Math.sin(ls * 0.55)) * Math.exp(-ls / 4.5);
    } else {
      dy += Math.min(26, h * 0.06) * Math.exp(-ls / 3) * Math.cos(ls * 0.95);
    }
    const q = Math.exp(-ls / 2.5);
    sx = 1 + 0.05 * q;
    sy = 1 - 0.07 * q;
    if (l < 12) tw = (l % 2 === 0 ? 1 : -1) * 7 * Math.exp(-l / 5);
  }
  const kicks = kickAt.map((k) => ({ at: k - at - fall, impulse: 0.6 * (random(seed + k) > 0.5 ? 1 : -1) }));
  const th = pendulum({ frames: durationInFrames, fps, period, damping: 0.09, theta0: swing, wind: 0.012, seed, kicks });
  const pf = Math.max(0, local - fall);
  let theta = local >= fall ? th[Math.min(th.length - 1, onN(pf, 2))] : 0;
  if (freezeAt !== undefined && frame >= freezeAt && (unfreezeAt === undefined || frame < unfreezeAt)) {
    const fz = Math.max(0, freezeAt - at - fall);
    theta = th[Math.min(th.length - 1, onN(fz, 2))];
  }
  if (exitAt !== undefined && frame >= exitAt) {
    const e = frame - exitAt;
    dy -= e * e * 3.2 + e * 6;
  }
  const deg = (-theta * 180) / Math.PI;
  const cx = x + w / 2;
  // threads are drawn in the rotated frame from the pivot (cx, threadTop)
  const anchors = threads === 1 ? [w / 2] : [w * 0.16, w * 0.84];
  return (
    <div style={{ position: "absolute", left: cx, top: threadTop, width: 0, height: 0, transform: `rotate(${deg}deg)`, transformOrigin: "0 0", zIndex: z }}>
      {!hideThreads &&
        anchors.map((ax, i) => {
          const x1 = ax - w / 2;
          const len = L + dy + 14;
          return (
            <svg key={i} style={{ position: "absolute", left: -2000, top: -2000, overflow: "visible" }} width={4000} height={4000}>
              <path
                d={
                  threads === 1
                    ? `M 2000 ${2000 - height} L 2000 2000 Q ${2000 + tw} ${2000 + len / 2} 2000 ${2000 + len}`
                    : `M ${2000 + x1} ${2000 - height} L ${2000 + x1} 2000 Q ${2000 + x1 + tw} ${2000 + len / 2} ${2000 + x1} ${2000 + len}`
                }
                stroke={threadColor}
                strokeWidth={3}
                fill="none"
                strokeLinecap="round"
              />
            </svg>
          );
        })}
      <div
        style={{
          position: "absolute",
          left: -w / 2,
          top: L + dy,
          width: w,
          height: h,
          transformOrigin: "50% 0%",
          transform: `scale(${sx}, ${sy})`,
        }}
      >
        {children}
      </div>
    </div>
  );
};

/** A rubber-stamp impression that thumps down at `at`. */
export const Stamp: React.FC<{ at: number; text: string; color?: string; size?: number; rot?: number; style?: React.CSSProperties; sub?: string }> = ({
  at,
  text,
  color = C.berry,
  size = 46,
  rot = -7,
  style,
  sub,
}) => {
  const frame = useCurrentFrame();
  const l = frame - at;
  if (l < 0) return null;
  const k = Math.min(1, l / 3);
  const sc = 1 + 0.35 * (1 - k);
  return (
    <div
      style={{
        display: "inline-block",
        padding: `${size * 0.22}px ${size * 0.45}px`,
        border: `${size * 0.09}px solid ${color}`,
        borderRadius: size * 0.25,
        color,
        fontFamily: FONT_BODY,
        fontWeight: 800,
        fontSize: size,
        lineHeight: 1.05,
        textTransform: "none",
        transform: `rotate(${rot}deg) scale(${sc})`,
        opacity: 0.88 * Math.min(1, l / 2 + 0.4),
        mixBlendMode: "multiply",
        textAlign: "center",
        ...style,
      }}
    >
      {text}
      {sub && <div style={{ fontSize: size * 0.62, marginTop: size * 0.08 }}>{sub}</div>}
    </div>
  );
};

/** A surtitle: one Nunito line on a dark felt strip, dropped in on the beat. */
export const Surtitle: React.FC<{ at: number; out?: number; text: string; x: number; y: number; w: number; size?: number; tone?: "night" | "cream"; align?: "center" | "left" }> = ({
  at,
  out,
  text,
  x,
  y,
  w,
  size = 50,
  tone = "night",
  align = "center",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < at || (out !== undefined && frame >= out + 6)) return null;
  const tr = springTrack({ frames: 30, fps, from: 30, to: 0, period: 0.35, damping: 0.55 });
  const dy = tr[Math.min(29, onN(frame - at, 2))];
  const fade = out !== undefined && frame >= out ? 1 - (frame - out) / 6 : 1;
  const bg = tone === "night" ? "rgba(28,17,41,.82)" : "rgba(251,241,225,.92)";
  const fg = tone === "night" ? C.cream : C.night;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y + dy,
        width: w,
        display: "flex",
        justifyContent: align === "center" ? "center" : "flex-start",
        opacity: fade * Math.min(1, (frame - at) / 3 + 0.2),
      }}
    >
      <div
        style={{
          position: "relative",
          padding: `${size * 0.32}px ${size * 0.55}px`,
          background: bg,
          color: fg,
          borderRadius: r4(size / 30),
          fontFamily: FONT_BODY,
          fontWeight: 800,
          fontSize: size,
          lineHeight: 1.22,
          textAlign: align,
          boxShadow: `0 ${size * 0.12}px ${size * 0.4}px rgba(10,4,20,.35)`,
          maxWidth: w,
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: size * 0.14,
            borderRadius: r4(size / 40),
            border: `${Math.max(2, size * 0.045)}px dashed ${tone === "night" ? "rgba(246,181,68,.38)" : "rgba(91,74,110,.35)"}`,
          }}
        />
        <span style={{ position: "relative" }}>{text}</span>
      </div>
    </div>
  );
};

/** Felt display headline (no thread); letters set as felt with a slight tilt each. */
export const FeltHead: React.FC<{ text: string; size: number; color?: string; accentFrom?: number; accent?: string; align?: "left" | "center"; style?: React.CSSProperties }> = ({
  text,
  size,
  color = C.cream,
  accentFrom,
  accent = C.amber,
  align = "center",
  style,
}) => {
  const words = text.split(" ");
  let li = 0;
  return (
    <div style={{ fontFamily: FONT_DISPLAY, fontSize: size, lineHeight: 0.98, textAlign: align, ...style }}>
      {words.map((w, wi) => (
        <span key={wi} style={{ display: "inline-block", whiteSpace: "nowrap", marginRight: wi < words.length - 1 ? size * 0.22 : 0 }}>
          {[...w].map((ch, ci) => {
            const i = li++;
            const col = accentFrom !== undefined && wi >= accentFrom ? accent : color;
            const rot = (random(text + i) - 0.5) * 5;
            return (
              <span
                key={ci}
                style={{
                  display: "inline-block",
                  transform: `rotate(${rot}deg)`,
                  filter: `drop-shadow(0 ${size * 0.035}px 0 rgba(10,4,20,.35)) drop-shadow(0 ${size * 0.07}px ${size * 0.08}px rgba(10,4,20,.3))`,
                }}
              >
                <span
                  style={{
                    backgroundImage: `url(${staticFile("tex/felt-0.png")}), linear-gradient(${col}, ${col})`,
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
              </span>
            );
          })}
        </span>
      ))}
    </div>
  );
};

/** The berry felt curtain, closing from both sides (0 = open, 1 = shut). */
export const Curtain: React.FC<{ close: number; fmt: "v" | "h" }> = ({ close, fmt }) => {
  const { width, height } = useVideoConfig();
  const src = staticFile(`gen/curtain-${fmt}.jpg`);
  const k = Math.max(0, Math.min(1, close));
  if (k <= 0) return null;
  const half = width / 2;
  const off = (1 - k) * (half + 40);
  const common: React.CSSProperties = { position: "absolute", top: 0, height, width: half + 2, overflow: "hidden" };
  const tint = fmt === "h" ? "saturate(0.92) brightness(0.86) hue-rotate(-4deg)" : "none";
  return (
    <>
      <div style={{ ...common, left: -off }}>
        <Img src={src} style={{ position: "absolute", left: 0, top: 0, width, height, objectFit: "cover", filter: tint }} />
      </div>
      <div style={{ ...common, left: half - 2 + off }}>
        <Img src={src} style={{ position: "absolute", left: -half + 2, top: 0, width, height, objectFit: "cover", filter: tint }} />
      </div>
    </>
  );
};

/** Curtain call: shut over 10 frames with a bounce from `at`, open again from `openAt`. */
export const curtainAmount = (frame: number, at: number, openAt?: number) => {
  let k = 0;
  if (frame >= at) {
    const l = frame - at;
    k = l < 10 ? 1 - Math.pow(1 - l / 10, 2) : 1;
    if (l >= 10 && l < 12) k = 0.985; // the 2-frame bounce
  }
  if (openAt !== undefined && frame >= openAt) {
    const l = frame - openAt;
    k = Math.max(0, 1 - Math.pow(l / 12, 1.6));
  }
  return k;
};

export const SafeDebug: React.FC = () => null;

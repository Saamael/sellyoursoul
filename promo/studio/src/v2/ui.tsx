import React from "react";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, continueRender, delayRender, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Grain, Vignette } from "../components/Atmos";

// v2 look: photoreal night desk (AI clips) + crisp developer screens drawn in code.

export const D = {
  bg: "#08080c",
  panel: "rgba(13,13,19,0.9)",
  panelEdge: "rgba(255,255,255,0.09)",
  text: "#ece8e1",
  dim: "#8f8b98",
  faint: "#5d5a66",
  green: "#7fdca0",
  red: "#ff6b57",
  coral: "#ef6a4c",
  amber: "#f6b544",
  blue: "#8ab4ff",
  cream: "#fbf1e1",
  mint: "#8fd6c0",
};
export const SANS = "'Inter', 'Segoe UI', system-ui, sans-serif";
export const MONO = "'Cascadia Mono', 'Consolas', ui-monospace, monospace";

const faces: Array<[string, string, string]> = [
  ["Inter", "fonts/Inter-Regular.ttf", "400"],
  ["Inter", "fonts/Inter-Medium.ttf", "500"],
  ["Inter", "fonts/Inter-SemiBold.ttf", "600"],
  ["Cascadia Mono", "fonts/CascadiaMono.ttf", "400"],
];
let loaded = false;
export function ensureFontsV2() {
  if (loaded || typeof document === "undefined") return;
  loaded = true;
  const h = delayRender("v2 fonts");
  Promise.all(
    faces.map(([family, file, weight]) => {
      const f = new FontFace(family, `url(${staticFile(file)})`, { weight });
      (document.fonts as any).add(f);
      return f.load();
    }),
  )
    .then(() => continueRender(h))
    .catch((e) => {
      console.error(e);
      continueRender(h);
    });
}

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
export const easeIn = (t: number) => Math.pow(clamp01(t), 3);

// ---------------------------------------------------------------- sound

export const Sfx2: React.FC<{ src: string; at: number; volume?: number; dur?: number; rate?: number; trim?: number }> = ({ src, at, volume = 1, dur = 72, rate = 1, trim = 0 }) => (
  <Sequence from={Math.max(0, Math.round(at))} durationInFrames={dur} layout="none">
    <Audio src={staticFile(`v2/audio/${src}`)} volume={volume} playbackRate={rate} trimBefore={trim > 0 ? trim : undefined} />
  </Sequence>
);

export const Bed: React.FC<{ src: string; from?: number; trim?: number; volume?: number; fadeIn?: number; fadeOut?: number; loop?: boolean; duck?: Array<[number, number]> }> = ({
  src,
  from = 0,
  trim = 0,
  volume = 0.5,
  fadeIn = 4,
  fadeOut = 12,
  loop,
  duck = [],
}) => {
  const { durationInFrames } = useVideoConfig();
  return (
    <Sequence from={from} layout="none">
      <Audio
        src={staticFile(`v2/audio/${src}`)}
        loop={loop}
        trimBefore={trim > 0 ? trim : undefined}
        volume={(f) => {
          const t = f + from;
          let v = volume * interpolate(f, [0, fadeIn], [0, 1], { extrapolateRight: "clamp" });
          v *= interpolate(t, [durationInFrames - fadeOut, durationInFrames], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          for (const [a, b] of duck) v *= interpolate(t, [a - 3, a, b, b + 6], [1, 0.4, 0.4, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          return v;
        }}
      />
    </Sequence>
  );
};

// ---------------------------------------------------------------- picture

/** An AI clip, cover-fit, with a slow push and an optional dim. Clips are 124 frames at 24 fps. */
export const Clip: React.FC<{ name: string; from: number; dur: number; trim?: number; rate?: number; zoom?: [number, number]; dim?: number; origin?: string }> = ({
  name,
  from,
  dur,
  trim = 0,
  rate = 1,
  zoom = [1.0, 1.04],
  dim = 0,
  origin = "50% 50%",
}) => (
  <Sequence from={from} durationInFrames={dur} layout="none">
    <ClipInner name={name} dur={dur} trim={trim} rate={rate} zoom={zoom} dim={dim} origin={origin} />
  </Sequence>
);
const ClipInner: React.FC<{ name: string; dur: number; trim: number; rate: number; zoom: [number, number]; dim: number; origin: string }> = ({ name, dur, trim, rate, zoom, dim, origin }) => {
  const f = useCurrentFrame();
  const z = zoom[0] + (zoom[1] - zoom[0]) * (f / Math.max(1, dur));
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `scale(${z})`, transformOrigin: origin }}>
        <OffthreadVideo
          src={staticFile(`v2/clips/${name}.mp4`)}
          muted
          playbackRate={rate}
          trimBefore={trim > 0 ? trim : undefined}
          style={{ width: "100%", height: "100%", objectFit: "cover", filter: "contrast(1.06) saturate(0.92) brightness(0.96)" }}
        />
      </AbsoluteFill>
      {dim > 0 && <AbsoluteFill style={{ background: `rgba(4,4,8,${dim})` }} />}
    </AbsoluteFill>
  );
};

export const Finish2: React.FC<{ grain?: number; vignette?: number }> = ({ grain = 0.1, vignette = 0.55 }) => (
  <>
    <Vignette strength={vignette} color="0,0,6" />
    <Grain opacity={grain} />
  </>
);

/** A soft dark gradient behind type (top or bottom band). */
export const Scrim: React.FC<{ side: "top" | "bottom"; size: number; strength?: number; opacity?: number }> = ({ side, size, strength = 0.75, opacity = 1 }) => (
  <div
    style={{
      position: "absolute",
      left: 0,
      right: 0,
      [side]: 0,
      height: size,
      opacity,
      background: `linear-gradient(${side === "top" ? "180deg" : "0deg"}, rgba(4,4,8,${strength}) 0%, rgba(4,4,8,${strength * 0.55}) 55%, rgba(4,4,8,0) 100%)`,
    }}
  />
);

// ---------------------------------------------------------------- type

/** A headline: words rise in quickly, one after another; fades out at `out`. */
export const Headline: React.FC<{
  at: number;
  out?: number;
  text: string;
  size: number;
  x: number;
  y: number;
  w: number;
  align?: "left" | "center";
  color?: string;
  accent?: { words: number[]; color: string };
  weight?: number;
}> = ({ at, out, text, size, x, y, w, align = "center", color = D.cream, accent, weight = 600 }) => {
  const frame = useCurrentFrame();
  if (frame < at || (out !== undefined && frame > out + 8)) return null;
  const fade = out !== undefined && frame > out ? 1 - (frame - out) / 8 : 1;
  const words = text.split(" ");
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: w,
        textAlign: align,
        fontFamily: SANS,
        fontWeight: weight,
        fontSize: size,
        lineHeight: 1.1,
        letterSpacing: "-0.025em",
        color,
        opacity: fade,
        textShadow: "0 2px 30px rgba(0,0,0,.6), 0 1px 3px rgba(0,0,0,.5)",
      }}
    >
      {words.map((wd, i) => {
        const e = easeOut((frame - at - i * 2) / 9);
        return (
          <span
            key={i}
            style={{
              display: "inline-block",
              opacity: e,
              transform: `translateY(${(1 - e) * 0.3 * size}px)`,
              marginRight: i < words.length - 1 ? "0.26em" : 0,
              color: accent?.words.includes(i) ? accent.color : undefined,
            }}
          >
            {wd}
          </span>
        );
      })}
    </div>
  );
};

export const Small: React.FC<{ at: number; out?: number; text: string; size: number; x: number; y: number; w: number; align?: "left" | "center"; color?: string; mono?: boolean }> = ({
  at,
  out,
  text,
  size,
  x,
  y,
  w,
  align = "center",
  color = D.dim,
  mono,
}) => {
  const frame = useCurrentFrame();
  if (frame < at || (out !== undefined && frame > out + 8)) return null;
  const k = easeOut((frame - at) / 10) * (out !== undefined && frame > out ? 1 - (frame - out) / 8 : 1);
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, textAlign: align, fontFamily: mono ? MONO : SANS, fontWeight: 500, fontSize: size, lineHeight: 1.3, color, opacity: k, textShadow: "0 1px 12px rgba(0,0,0,.7)" }}>
      {text}
    </div>
  );
};

// ---------------------------------------------------------------- screens

export type Seg = { t: string; c?: string; bg?: string; b?: boolean; swap?: { at: number; to: string } }; // swap: redact t, type `to`
export type TLine = { at: number; segs: Seg[]; type?: number }; // type: characters per frame (typewriter)

/** A terminal window; lines appear at their frame, newest at the bottom, older lines scroll up. */
export const Terminal: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  size: number;
  lines: TLine[];
  at?: number;
  out?: number;
  lineGap?: number;
}> = ({ x, y, w, h, title, size, lines, at = 0, out, lineGap = 1.5 }) => {
  const frame = useCurrentFrame();
  if (frame < at || (out !== undefined && frame > out + 8)) return null;
  const inK = easeOut((frame - at) / 8);
  const outK = out !== undefined && frame > out ? 1 - (frame - out) / 8 : 1;
  const bar = size * 1.7;
  const lh = size * lineGap;
  const shown = lines.filter((l) => frame >= l.at);
  const cap = Math.max(1, Math.floor((h - bar - size) / lh));
  const vis = shown.slice(-cap);
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y + (1 - inK) * 30,
        width: w,
        height: h,
        opacity: inK * outK,
        borderRadius: size * 0.55,
        background: D.panel,
        border: `1.5px solid ${D.panelEdge}`,
        boxShadow: "0 30px 80px rgba(0,0,0,.55)",
        backdropFilter: "blur(14px)",
        overflow: "hidden",
        fontFamily: MONO,
        fontSize: size,
      }}
    >
      <div style={{ height: bar, display: "flex", alignItems: "center", gap: size * 0.4, padding: `0 ${size * 0.7}px`, borderBottom: `1px solid ${D.panelEdge}` }}>
        {[0, 1, 2].map((i) => (
          <div key={i} style={{ width: size * 0.42, height: size * 0.42, borderRadius: "50%", background: "rgba(255,255,255,.16)" }} />
        ))}
        <div style={{ marginLeft: size * 0.4, color: D.faint, fontSize: size * 0.72, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{title}</div>
      </div>
      <div style={{ padding: `${size * 0.5}px ${size * 0.8}px` }}>
        {vis.map((l, i) => {
          const full = l.segs.map((s) => s.t).join("");
          const n = l.type ? Math.min(full.length, Math.floor((frame - l.at + 1) * l.type)) : full.length;
          let left = n;
          return (
            <div key={i} style={{ height: lh, lineHeight: `${lh}px`, whiteSpace: "pre", color: D.text }}>
              {l.segs.map((s, j) => {
                const take = Math.max(0, Math.min(s.t.length, left));
                left -= take;
                if (take <= 0) return null;
                if (s.swap && frame >= s.swap.at) {
                  const k = frame - s.swap.at;
                  if (k < 5)
                    return (
                      <span key={j} style={{ color: D.red, background: "rgba(255,107,87,.22)", textDecoration: "line-through", textDecorationThickness: size * 0.12, borderRadius: size * 0.15, padding: `0 ${size * 0.12}px`, opacity: 1 - k * 0.12 }}>
                        {s.t}
                      </span>
                    );
                  const n2 = Math.min(s.swap.to.length, Math.floor((k - 4) * 1.6));
                  return (
                    <span key={j} style={{ color: "#0b2a1e", background: D.mint, fontWeight: 700, borderRadius: size * 0.15, padding: `0 ${size * 0.12}px` }}>
                      {s.swap.to.slice(0, Math.max(1, n2))}
                    </span>
                  );
                }
                return (
                  <span key={j} style={{ color: s.c, background: s.bg, fontWeight: s.b ? 700 : 400, borderRadius: size * 0.15, padding: s.bg ? `0 ${size * 0.12}px` : undefined }}>
                    {s.t.slice(0, take)}
                  </span>
                );
              })}
              {l.type && n < full.length && <span style={{ background: D.amber, color: D.amber }}>▋</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/** A phone-style notification card. */
export const Toast: React.FC<{ x: number; y: number; w: number; size: number; name: string; text: string; time?: string; enter: number; opacity?: number }> = ({
  x,
  y,
  w,
  size,
  name,
  text,
  time = "now",
  enter,
  opacity = 1,
}) => {
  const k = easeOut(enter);
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y - (1 - k) * size * 1.2,
        width: w,
        opacity: k * opacity,
        transform: `scale(${0.94 + 0.06 * k})`,
        transformOrigin: "50% 0%",
        borderRadius: size * 0.75,
        padding: `${size * 0.55}px ${size * 0.65}px`,
        background: "rgba(28,28,34,0.82)",
        border: "1px solid rgba(255,255,255,.08)",
        backdropFilter: "blur(18px)",
        boxShadow: "0 16px 40px rgba(0,0,0,.45)",
        display: "flex",
        gap: size * 0.55,
        alignItems: "center",
        fontFamily: SANS,
      }}
    >
      <div style={{ width: size * 1.6, height: size * 1.6, borderRadius: size * 0.42, background: "linear-gradient(160deg, #3b3b46, #24242c)", flex: "none", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: size * 0.8, height: size * 0.62, borderRadius: size * 0.2, background: D.text, opacity: 0.85 }} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", color: D.text, fontWeight: 600, fontSize: size * 0.82 }}>
          <span>{name}</span>
          <span style={{ color: D.dim, fontWeight: 400, fontSize: size * 0.7 }}>{time}</span>
        </div>
        <div style={{ color: D.text, fontSize: size, fontWeight: 400, marginTop: size * 0.1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{text}</div>
      </div>
    </div>
  );
};

/** End card: two lines, the address, one small honest line. */
export const EndCard: React.FC<{ at: number; l1: string; l2: string; l2color?: string; url: string; small: string; fmt: "v" | "h" }> = ({ at, l1, l2, l2color = D.coral, url, small, fmt }) => {
  const frame = useCurrentFrame();
  if (frame < at) return null;
  const v = fmt === "v";
  const big = v ? 100 : 132;
  const left = v ? 76 : 140;
  const top = v ? 640 : 300;
  const w = v ? 960 : 1300;
  const urlK = easeOut((frame - at - 24) / 10);
  const smallK = easeOut((frame - at - 34) / 12);
  return (
    <>
      <Headline at={at} text={l1} size={big} x={left} y={top} w={w} align="left" />
      <Headline at={at + 12} text={l2} size={big} x={left} y={top + big * 1.12} w={w} align="left" color={l2color} />
      <div style={{ position: "absolute", left, top: top + big * 2.55, opacity: urlK, transform: `translateY(${(1 - urlK) * 16}px)`, fontFamily: MONO, fontSize: v ? 50 : 52, color: D.cream }}>
        {url}
        <div style={{ height: 3, marginTop: 8, width: `${urlK * 100}%`, background: D.coral, borderRadius: 2 }} />
      </div>
      <div style={{ position: "absolute", left, top: v ? 1430 : 900, width: v ? 920 : 1600, opacity: smallK, fontFamily: SANS, fontWeight: 500, fontSize: v ? 34 : 34, color: D.dim }}>{small}</div>
    </>
  );
};

/** An answer from a soul, streamed word by word, credited honestly. */
export const AnswerCard2: React.FC<{ x: number; y: number; w: number; size: number; at: number; out?: number; soul: string; paras: string[]; wps?: number; credit: string }> = ({
  x,
  y,
  w,
  size,
  at,
  out,
  soul,
  paras,
  wps = 9,
  credit,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < at || (out !== undefined && frame > out + 8)) return null;
  const inK = easeOut((frame - at) / 8);
  const outK = out !== undefined && frame > out ? 1 - (frame - out) / 8 : 1;
  const shownWords = Math.floor(((frame - at - 6) / fps) * wps);
  let left = Math.max(0, shownWords);
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y + (1 - inK) * 30,
        width: w,
        opacity: inK * outK,
        borderRadius: size * 0.6,
        padding: `${size * 0.8}px ${size * 0.9}px`,
        background: "rgba(13,13,19,0.9)",
        border: `1.5px solid ${D.panelEdge}`,
        boxShadow: "0 30px 80px rgba(0,0,0,.55)",
        backdropFilter: "blur(14px)",
        fontFamily: SANS,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: size * 0.45, marginBottom: size * 0.55, fontSize: size * 0.72, color: D.dim }}>
        <span style={{ color: D.text, fontWeight: 600 }}>{soul}</span>
        <span style={{ background: D.amber, color: "#3d2406", fontWeight: 600, borderRadius: size * 0.25, padding: `0 ${size * 0.3}px` }}>demo soul</span>
        <span style={{ marginLeft: "auto", fontFamily: MONO }}>5¢</span>
      </div>
      {paras.map((p, i) => {
        const words = p.split(" ");
        const take = Math.min(words.length, left);
        left -= take;
        return (
          <div key={i} style={{ color: D.text, fontSize: size, lineHeight: 1.35, fontWeight: 500, marginBottom: size * 0.45, minHeight: size * 1.35 }}>
            {words.slice(0, take).join(" ")}
            {take > 0 && take < words.length && <span style={{ color: D.amber }}> ▋</span>}
          </div>
        );
      })}
      <div style={{ marginTop: size * 0.3, fontSize: size * 0.62, color: D.faint }}>{credit}</div>
    </div>
  );
};

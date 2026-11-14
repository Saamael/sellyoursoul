import React from "react";
import { staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { onN, springTrack } from "../lib/physics";
import { C, FONT_BODY, FONT_DISPLAY } from "../lib/tokens";
import { Badge, Patch } from "./FeltUI";

// Felt rebuilds of the live site's UI (design/round-2/landing/assets/css/felt.css, summon.css).
// Every size takes a scale `s` (1 = the site's CSS px).

/** The footlights credit meter: 20 bulbs. `lit` bulbs glow; bulb `going` snuffs out from frame `goingAt`. */
export const BulbMeter: React.FC<{
  s?: number;
  total?: number;
  lit: number;
  going?: number; // index of the bulb that is going out (0-based)
  goingAt?: number; // frame
  width?: number;
}> = ({ s = 1, total = 20, lit, going, goingAt = 0, width }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = (frame - goingAt) / fps; // seconds into the snuff
  // snuff keyframes: 0 1, .2 .3, .35 1, .55 .2, .7 .8, 1 -> off (over 0.9 s), stepped
  const snuff = (u: number) => {
    const k = u / 0.9;
    if (k < 0) return 1;
    if (k < 0.2) return 1;
    if (k < 0.35) return 0.3;
    if (k < 0.55) return 1;
    if (k < 0.7) return 0.2;
    if (k < 1) return 0.8;
    return 0;
  };
  const bulb = 13 * s;
  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        justifyContent: "space-between",
        gap: 4 * s,
        padding: `${9 * s}px ${14 * s}px ${11 * s}px`,
        borderRadius: `${10 * s}px ${12 * s}px ${9 * s}px ${11 * s}px`,
        background: "linear-gradient(#6e4522, #5a3619)",
        boxShadow: `0 ${4 * s}px 0 #3d230d, inset 0 ${2 * s}px 0 rgba(255,220,170,.15)`,
        width,
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 8 * s,
          right: 8 * s,
          top: 4 * s,
          borderTop: `${1.5 * s}px dashed rgba(255,220,160,.35)`,
        }}
      />
      {Array.from({ length: total }).map((_, i) => {
        let on = i < lit ? 1 : 0;
        if (going === i) on = snuff(t);
        return (
          <div key={i} style={{ position: "relative", width: bulb, height: bulb, flex: "none" }}>
            <div style={{ position: "absolute", inset: 0, borderRadius: "50%", background: "#3b2615", boxShadow: "inset 0 1px 2px rgba(0,0,0,.6)" }} />
            <div
              style={{
                position: "absolute",
                inset: 0,
                borderRadius: "50%",
                background: "radial-gradient(circle at 40% 35%, #fff6d8, #ffcc66 45%, #f0a43a)",
                boxShadow: `0 0 ${8 * s}px ${2 * s}px rgba(255,196,90,.55), 0 0 ${22 * s}px ${4 * s}px rgba(255,170,60,.25)`,
                opacity: on,
              }}
            />
          </div>
        );
      })}
    </div>
  );
};

export const MeterText: React.FC<{ cents: number; s?: number }> = ({ cents, s = 1 }) => {
  const q = Math.floor(cents / 5);
  return (
    <div style={{ fontFamily: FONT_BODY, fontWeight: 700, fontSize: 17 * s, color: C.cream, textAlign: "center" }}>
      <b style={{ fontFamily: FONT_DISPLAY, fontWeight: 400, fontSize: 30 * s, color: C.amber, marginRight: 4 * s }}>
        ${(cents / 100).toFixed(2)}
      </b>{" "}
      of free credit: {q} questions
    </div>
  );
};

/** The wooden half-oval stage from the summon page. */
export const StageFloor: React.FC<{ width: number; s?: number; glow?: number }> = ({ width, s = 1, glow = 1 }) => (
  <div
    style={{
      position: "relative",
      width,
      height: 54 * s,
      borderRadius: `50% 50% ${14 * s}px ${14 * s}px / 100% 100% ${14 * s}px ${14 * s}px`,
      background: `radial-gradient(60% 80% at 50% 20%, rgba(255,214,140,${0.22 * glow}), transparent 70%), repeating-linear-gradient(90deg, transparent 0 ${46 * s}px, rgba(30,14,6,.35) ${46 * s}px ${48 * s}px), linear-gradient(#6b4424, #4a2d17)`,
      boxShadow: `inset 0 ${3 * s}px 0 rgba(255,220,170,.18), 0 ${6 * s}px 0 #2e1a0c`,
    }}
  >
    <div style={{ position: "absolute", left: "6%", right: "6%", top: 10 * s, borderTop: `${2 * s}px dashed rgba(255,220,160,.22)`, borderRadius: "50%" }} />
  </div>
);

/** Fly bar (batten) with two lines and brass rings: the answer card hangs from it. */
const FlyBar: React.FC<{ s: number; loft: number }> = ({ s, loft }) => (
  <>
    <div
      style={{
        position: "absolute",
        left: "6%",
        right: "6%",
        top: 0,
        height: 12 * s,
        borderRadius: 6 * s,
        background: "linear-gradient(#a06a37, #7c4f26 60%, #61391a)",
        boxShadow: `0 ${3 * s}px 0 #4a2b12, 0 ${8 * s}px ${12 * s}px rgba(0,0,0,.3)`,
      }}
    >
      <div style={{ position: "absolute", left: 4 * s, right: 4 * s, top: 5 * s, borderTop: `${1.5 * s}px dashed rgba(255,220,160,.55)` }} />
    </div>
    {["12%", "88%"].map((x) => (
      <div key={x} style={{ position: "absolute", top: 6 * s, left: x, width: 1.5 * s, height: 26 * s, background: "rgba(251,241,225,.6)" }}>
        <div style={{ position: "absolute", left: 0, bottom: "100%", width: 1.5 * s, height: 3000, background: "rgba(251,241,225,.6)", opacity: loft }} />
        <div
          style={{
            position: "absolute",
            left: -6 * s,
            bottom: -8 * s,
            width: 13 * s,
            height: 13 * s,
            borderRadius: "50%",
            border: `${3 * s}px solid ${C.brass}`,
            boxSizing: "border-box",
          }}
        />
      </div>
    ))}
  </>
);

/**
 * The answer card, lowered from the fly loft on a spring at `at`, then words arrive
 * at `wps` words per second (the site grows the card as words arrive).
 */
export const AnswerCard: React.FC<{
  from: string;
  badge?: "verified" | "demo" | "unverified";
  paragraphs: string[];
  at?: number;
  textAt?: number;
  wps?: number;
  s?: number;
  width: number;
  dropFrom?: number; // px above
  highlight?: string; // a phrase to underline in amber once fully typed
  highlightAt?: number;
  minHeight?: number;
  showAll?: boolean;
}> = ({ from, badge = "verified", paragraphs, at = 0, textAt, wps = 9, s = 1, width, dropFrom = 900, highlight, highlightAt, minHeight, showAll }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const tr = springTrack({ frames: durationInFrames, fps, from: -dropFrom, to: 0, at, period: 0.55, damping: 0.5 });
  const y = frame < at ? -dropFrom : tr[frame];
  const loft = frame < at ? 1 : Math.max(0, 1 - (frame - at) / (fps * 1.2));
  const tStart = textAt ?? at + Math.round(fps * 0.6);
  const words = paragraphs.map((p) => p.split(" "));
  let budget = showAll ? 1e9 : Math.max(0, Math.floor(((onN(frame, 2) - tStart) / fps) * wps));
  const hlOn = highlight && highlightAt !== undefined && frame >= highlightAt;
  const hlK = hlOn ? Math.min(1, (frame - (highlightAt as number)) / 8) : 0;
  return (
    <div style={{ position: "relative", width, paddingTop: 30 * s, transform: `translateY(${y}px)` }}>
      <FlyBar s={s} loft={loft} />
      <div
        style={{
          position: "relative",
          background: C.cream,
          color: C.night,
          borderRadius: `${26 * s}px ${32 * s}px ${24 * s}px ${28 * s}px`,
          padding: `${30 * s}px ${34 * s}px ${26 * s}px`,
          boxShadow: `0 ${8 * s}px 0 #cdb38c, 0 ${24 * s}px ${40 * s}px rgba(8,3,16,.4)`,
          minHeight,
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 9 * s,
            border: `${2.5 * s}px dashed rgba(42,27,61,.25)`,
            borderRadius: `${20 * s}px ${26 * s}px ${18 * s}px ${22 * s}px`,
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: `${26 * s}px ${32 * s}px ${24 * s}px ${28 * s}px`,
            backgroundImage: `url(${staticFile("tex/felt-1.png")})`,
            backgroundSize: `${1100 * s}px`,
            mixBlendMode: "soft-light",
            opacity: 0.55,
          }}
        />
        <div style={{ position: "relative", display: "flex", alignItems: "center", gap: 12 * s, marginBottom: 12 * s, flexWrap: "wrap" }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontSize: 34 * s, lineHeight: 1 }}>{from}</div>
          <Badge kind={badge} s={s * 0.9} />
        </div>
        <div style={{ position: "relative", fontFamily: FONT_BODY, fontSize: 18 * s, lineHeight: 1.6 }}>
          {words.map((ws, pi) => {
            if (budget <= 0) return null;
            const shown = ws.slice(0, budget);
            budget -= ws.length;
            const text = shown.join(" ");
            let content: React.ReactNode = text;
            if (highlight && text.includes(highlight)) {
              const i = text.indexOf(highlight);
              content = (
                <>
                  {text.slice(0, i)}
                  <span style={{ position: "relative", display: "inline" }}>
                    {highlight}
                    <span
                      style={{
                        position: "absolute",
                        left: 0,
                        bottom: -2 * s,
                        height: 5 * s,
                        width: `${hlK * 100}%`,
                        background: C.amber,
                        borderRadius: 4 * s,
                        opacity: 0.9,
                      }}
                    />
                  </span>
                  {text.slice(i + highlight.length)}
                </>
              );
            }
            return (
              <p key={pi} style={{ margin: `0 0 ${0.85 * 18 * s}px` }}>
                {content}
              </p>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/** The ask box: a night felt input with the amber focus ring, typed text and the "Ask for 5¢" patch. */
export const AskBox: React.FC<{
  text: string;
  typeAt?: number;
  cps?: number; // characters per second
  pressAt?: number;
  s?: number;
  width: number;
  label?: string;
  tone?: "night" | "cream";
}> = ({ text, typeAt = 0, cps = 28, pressAt, s = 1, width, label = "Ask for 5¢", tone = "night" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const n = Math.max(0, Math.min(text.length, Math.floor(((frame - typeAt) / fps) * cps)));
  const typing = n < text.length && frame >= typeAt;
  const caretOn = Math.floor(frame / 12) % 2 === 0 || typing;
  const press = pressAt !== undefined ? Math.max(0, 1 - Math.abs(frame - pressAt - 2) / 3) : 0;
  const bg = tone === "night" ? "#3a2853" : C.cream;
  const fg = tone === "night" ? C.cream : C.night;
  return (
    <div
      style={{
        position: "relative",
        width,
        background: bg,
        color: fg,
        borderRadius: `${20 * s}px ${26 * s}px ${18 * s}px ${24 * s}px`,
        padding: `${18 * s}px ${22 * s}px ${78 * s}px`,
        boxShadow: `0 0 0 ${3 * s}px ${C.amber}, 0 ${10 * s}px ${30 * s}px rgba(8,3,16,.45)`,
        fontFamily: FONT_BODY,
        fontSize: 21 * s,
        lineHeight: 1.45,
        minHeight: 150 * s,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 8 * s,
          borderRadius: `${15 * s}px ${20 * s}px ${13 * s}px ${18 * s}px`,
          border: `${2.4 * s}px dashed rgba(246,181,68,.45)`,
        }}
      />
      <span style={{ position: "relative" }}>
        {text.slice(0, n)}
        <span style={{ opacity: caretOn ? 1 : 0, color: C.amber }}>|</span>
      </span>
      <div style={{ position: "absolute", right: 14 * s, bottom: 14 * s }}>
        <Patch label={label} s={s * 0.85} press={press} tilt={-2} />
      </div>
    </div>
  );
};

/** A soul's hang-tag from the rail: name, trade, price, badge. */
export const SoulTag: React.FC<{ name: string; trade: string; badge: "verified" | "demo" | "unverified"; s?: number; width?: number }> = ({
  name,
  trade,
  badge,
  s = 1,
  width = 210,
}) => (
  <div
    style={{
      position: "relative",
      width: width * s,
      padding: `${16 * s}px ${14 * s}px ${14 * s}px`,
      background: C.cream,
      color: C.night,
      borderRadius: `${14 * s}px ${18 * s}px ${12 * s}px ${16 * s}px`,
      boxShadow: `0 ${5 * s}px 0 #cdb38c, 0 ${12 * s}px ${22 * s}px rgba(8,3,16,.4)`,
      textAlign: "center",
      fontFamily: FONT_BODY,
    }}
  >
    <div style={{ position: "absolute", inset: 6 * s, borderRadius: `${10 * s}px ${14 * s}px ${9 * s}px ${12 * s}px`, border: `${2 * s}px dashed rgba(42,27,61,.28)` }} />
    <div
      style={{
        position: "absolute",
        left: "50%",
        top: -7 * s,
        width: 14 * s,
        height: 14 * s,
        marginLeft: -7 * s,
        borderRadius: "50%",
        border: `${3 * s}px solid ${C.brass}`,
        background: C.cream,
        boxSizing: "border-box",
      }}
    />
    <div style={{ position: "relative", fontFamily: FONT_DISPLAY, fontSize: 30 * s, lineHeight: 1 }}>{name}</div>
    <div style={{ position: "relative", fontSize: 14 * s, fontWeight: 700, color: C.mutedInk, marginTop: 4 * s, lineHeight: 1.25 }}>{trade}</div>
    <div style={{ position: "relative", display: "flex", justifyContent: "center", alignItems: "center", gap: 8 * s, marginTop: 8 * s }}>
      <span style={{ fontSize: 14 * s, fontWeight: 800 }}>5¢ an answer</span>
      <Badge kind={badge} s={s * 0.75} />
    </div>
  </div>
);

import React from "react";
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Eyes } from "../components/Eyes";
import { animFrame, cut } from "../lib/assets";
import { ensureFonts } from "../lib/fonts";
import { springTrack } from "../lib/physics";
import { C, FONT_BODY, FONT_MONO } from "../lib/tokens";
import { Backdrop, Curtain, FeltHead, FeltTag, Finish, Hung, Music, Sfx, Surtitle, curtainAmount } from "./kit";

ensureFonts();

// Film 2, "Skeletons" (why trust). 9:16, 14.0 s = 336 frames at 24 fps, 120 BPM (a beat = 12 frames,
// the music starts at frame 6, so beats fall on 6, 18, 30 ...).
export const F2_V_FRAMES = 336;
const FLOOR_Y = 1440;

const T = {
  pageDrop: 26, // medium shot: the notes drop in front of the wardrobe
  ecu: 42, // cut to the macro of the page
  jar: 126, // cut to the jar
  scroll: 128, // the rolled page drops in
  lid: 135, // the lid falls (lands on 138)
  seal: 144, // sealed: the soul glows up inside, stitches ring the lid
  hook: 154, // a hook lowers on a line
  hookCatch: 162,
  pull2: [164, 186] as const,
  eye: [174, 186] as const,
  slip: 186,
  card: 198, // one answer card slides out from under the lid
  cardOn: 204, // and lands on the hook
  hookOut: 210,
  curtain: 234,
  e1: 246,
  e2: 258,
  e3: 270,
  open: 306,
  loopHL: 322, // the headline drops again, so frame 335 leads into frame 0
  crack: 328, // the door cracks open again (clip frames 1..8; frame 0 shows clip frame 9)
};

type Run = { line: number; snips: number[]; pull: [number, number]; patch: number; sew: [number, number]; big?: boolean };
const RUNS: Run[] = [
  { line: 0, snips: [48, 54, 60], pull: [62, 76], patch: 78, sew: [80, 90], big: true },
  { line: 1, snips: [90], pull: [91, 95], patch: 96, sew: [97, 101] },
  { line: 4, snips: [102], pull: [103, 107], patch: 108, sew: [109, 113] },
];

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const twos = (f: number) => f - (((f % 2) + 2) % 2);
const ease = (t: number) => t * t * (3 - 2 * t);

// ------------------------------------------------------------- the wardrobe

const WARD = { x: 540, bottom: 1578, w: 760 };
const WARD_ASPECT = 1044 / 799;
const WARD_FEET = 0.952; // feet line, as a fraction of the clip frame's height

/** Which clip frame shows at a film frame. */
function wardrobeFrame(frame: number): { clip: "skeleton-closet" | "skeleton-closet-exit"; n: number } {
  if (frame < 8) return { clip: "skeleton-closet", n: 9 + frame }; // the door snaps open, on ones
  if (frame < 12) return { clip: "skeleton-closet", n: frame < 10 ? 17 : 19 };
  if (frame < 20) return { clip: "skeleton-closet", n: 33 + (frame - 12) }; // "shh", on ones
  if (frame < T.curtain + 4) return { clip: "skeleton-closet", n: Math.min(48, 41 + Math.floor((frame - 20) / 2)) }; // wink at 43, hold
  if (frame < T.crack) return { clip: "skeleton-closet-exit", n: Math.min(48, 9 + Math.floor((frame - (T.curtain + 4)) / 2)) }; // wave, shut the door
  return { clip: "skeleton-closet", n: Math.min(8, 1 + (frame - T.crack)) };
}

const Wardrobe: React.FC<{ frame: number; blur?: number; scale?: number; dx?: number; dy?: number }> = ({ frame, blur = 0, scale = 1, dx = 0, dy = 0 }) => {
  const { clip, n } = wardrobeFrame(frame);
  const w = WARD.w * scale;
  const h = w * WARD_ASPECT;
  const top = WARD.bottom + dy - h;
  const feet = top + h * WARD_FEET;
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: WARD.x + dx - w * 0.4,
          top: feet - h * 0.028,
          width: w * 0.8,
          height: h * 0.06,
          borderRadius: "50%",
          background: "radial-gradient(closest-side, rgba(60,32,30,.5), rgba(60,32,30,0))",
          filter: `blur(${5 + blur}px)`,
        }}
      />
      <Img src={animFrame(clip, n)} style={{ position: "absolute", left: WARD.x - w / 2 + dx, top, width: w, height: h, filter: blur ? `blur(${blur}px)` : undefined }} />
    </>
  );
};

// ------------------------------------------------------------- sewn text

/** Text sewn in a running stitch (dashed outlines). x0..x1 clips it horizontally; `holes` shows only needle holes. */
const Sewn: React.FC<{ id: string; text: string; size: number; color: string; mono?: boolean; x0?: number; x1?: number; holes?: boolean; opacity?: number }> = ({
  id,
  text,
  size,
  color,
  mono,
  x0,
  x1,
  holes,
  opacity = 1,
}) => {
  const clip = x0 !== undefined || x1 !== undefined;
  const a = x0 ?? -200;
  const b = x1 ?? 4000;
  if (b <= a || opacity <= 0) return null;
  const dash = `${size * 0.12} ${size * 0.075}`;
  const sw = size * 0.08;
  const common = { x: 0, y: size, fontFamily: mono ? FONT_MONO : FONT_BODY, fontWeight: mono ? 700 : 800, fontSize: size, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg width={10} height={10} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", opacity }}>
      {clip && (
        <defs>
          <clipPath id={id}>
            <rect x={a} y={-80} width={b - a} height={size * 2 + 160} />
          </clipPath>
        </defs>
      )}
      <g clipPath={clip ? `url(#${id})` : undefined}>
        {holes ? (
          <text {...common} fill="none" stroke="rgba(110,78,58,.6)" strokeWidth={size * 0.05} strokeDasharray={`0.1 ${size * 0.195 - 0.1}`}>
            {text}
          </text>
        ) : (
          <>
            <text {...common} fill={color} fillOpacity={0.14}>
              {text}
            </text>
            <text {...common} fill="none" stroke="rgba(70,35,30,.3)" strokeWidth={sw} strokeDasharray={dash} transform={`translate(${size * 0.012} ${size * 0.035})`}>
              {text}
            </text>
            <text {...common} fill="none" stroke={color} strokeWidth={sw} strokeDasharray={dash}>
              {text}
            </text>
            <text {...common} fill="none" stroke="rgba(255,244,230,.5)" strokeWidth={size * 0.022} strokeDasharray={dash} transform={`translate(${-size * 0.01} ${-size * 0.014})`}>
              {text}
            </text>
          </>
        )}
      </g>
    </svg>
  );
};

// ------------------------------------------------------------- the notes page
// Everything below is laid out in the page's own box (960 px wide), so the same page can hang
// small in the medium shot and fill the macro.

export const PAGE = { left: -70, top: 330, w: 960 };
const NS = 60; // stitch-text size
const NX = 182;
const NY0 = 360;
const NGAP = 140;
type NoteLine = { pre: string; preW: number; secret?: string; secW?: number; ph?: string; phW?: number };
// widths measured from nunito-800 at 60 px (PIL); placeholders are the seller prompt's own
const NOTE: NoteLine[] = [
  { pre: "Client: ", preW: 205, secret: "M. Pellworth", secW: 374, ph: "[client]", phW: 290 },
  { pre: "", preW: 0, secret: "m@pellworth.example", secW: 654, ph: "[email]", phW: 254 },
  { pre: "Avoid pine for the top.", preW: 645 },
  { pre: "It dents under a fork.", preW: 608 },
  { pre: "Key: ", preW: 139, secret: "••••••••", secW: 248, ph: "[removed]", phW: 326 },
];
const lineTop = (i: number) => NY0 + i * NGAP;
const midY = (i: number) => lineTop(i) + NS * 0.62;
const secStart = (n: NoteLine) => n.preW - 8;
const secEnd = (n: NoteLine) => n.preW + (n.secW ?? 0) + 12;
const runOf = (line: number) => RUNS.find((r) => r.line === line);

const Patch: React.FC<{ at: number; frame: number; x: number; w: number; text: string; sewK: number; id: string }> = ({ at, frame, x, w, text, sewK, id }) => {
  const l = frame - at;
  const drop = l < 3 ? [-40, -14, 0][l] : 0;
  const sq = l === 3 ? 1.07 : l === 4 ? 0.98 : 1;
  const h = NS * 1.25 + 28;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: -16 + drop,
        width: w,
        height: h,
        transform: `scale(${sq}, ${2 - sq}) rotate(-1.2deg)`,
        transformOrigin: "50% 100%",
        background: "#fff7ea",
        borderRadius: "14px 18px 12px 16px",
        boxShadow: "0 3px 0 #dcc6a2, 0 8px 14px rgba(80,50,40,.28)",
      }}
    >
      <div style={{ position: "absolute", inset: 0, borderRadius: "inherit", backgroundImage: `url(${staticFile("tex/felt-1.png")})`, backgroundSize: "700px", mixBlendMode: "multiply", opacity: 0.32 }} />
      <div style={{ position: "absolute", inset: 7, borderRadius: "10px 14px 9px 12px", border: `3px dashed ${C.coral}`, opacity: 0.75 }} />
      <div style={{ position: "absolute", left: 20, top: 12 }}>
        <Sewn id={id} text={text} size={NS} color={C.night} mono x0={-10} x1={-10 + (w - 20) * sewK} />
      </div>
    </div>
  );
};

const NoteLineView: React.FC<{ i: number; frame: number }> = ({ i, frame }) => {
  const n = NOTE[i];
  const r = runOf(i);
  const pre = n.pre ? <Sewn id={`pre${i}`} text={n.pre} size={NS} color={C.mutedInk} /> : null;
  if (!r || !n.secret) return <div style={{ position: "absolute", left: NX, top: lineTop(i) }}>{pre}</div>;
  const full = n.pre + n.secret;
  const k = clamp01((frame - r.pull[0]) / (r.pull[1] - r.pull[0]));
  const a = secStart(n);
  const b = secEnd(n);
  const cutX = a + (b - a) * (1 - k);
  const patchOn = frame >= r.patch;
  const holesK = patchOn ? clamp01(1 - (frame - r.patch) / 8) : 1;
  const sewK = clamp01((frame - r.sew[0]) / (r.sew[1] - r.sew[0]));
  return (
    <div style={{ position: "absolute", left: NX, top: lineTop(i) }}>
      {pre}
      {!patchOn && <Sewn id={`sec${i}`} text={full} size={NS} color={C.coral} x0={a} x1={cutX} />}
      {k > 0 && <Sewn id={`hol${i}`} text={full} size={NS} color={C.coral} x0={cutX} x1={b} holes opacity={holesK} />}
      {patchOn && <Patch at={r.patch} frame={frame} x={n.preW - 18} w={(n.phW ?? 280) + 40} text={n.ph ?? ""} sewK={sewK} id={`ph${i}`} />}
    </div>
  );
};

// --- the seam ripper (mirrored, so it comes in from the lower right, tip first)
const RIP_W = 400;
const RIP_TIP = { x: 1 - 0.921, y: 0.02 };
const RIP_AXIS = { x: -0.232, y: -0.973 }; // towards the tip after the 15 degree turn
const RIP_AT = [RUNS[0], RUNS[1], RUNS[2]].map((r) => ({ x: NX + secEnd(NOTE[r.line]) - 6, y: midY(r.line) }));

function ripperAt(frame: number): { x: number; y: number } | null {
  const [P0, P1, P2] = RIP_AT;
  const back = { x: P0.x + 14, y: P0.y + 40 };
  const lerp = (p: { x: number; y: number }, q: { x: number; y: number }, t: number) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
  if (frame < 43 || frame > 114) return null;
  if (frame < 48) return lerp({ x: P0.x + 360, y: P0.y + 640 }, P0, ease(twos(frame - 43) / 5));
  if (frame < 62) return P0;
  if (frame < 78) return back;
  if (frame < 88) return lerp(back, P1, ease(twos(frame - 78) / 10));
  if (frame < 92) return P1;
  if (frame < 100) return lerp(P1, P2, ease(twos(frame - 92) / 8));
  if (frame < 104) return P2;
  const t = (frame - 104) / 10;
  return { x: P2.x + 420 * t * t, y: P2.y + 700 * t * t };
}

const Ripper: React.FC<{ frame: number }> = ({ frame }) => {
  const p = ripperAt(frame);
  if (!p) return null;
  const rip = cut("prop-seam-ripper");
  const rW = RIP_W;
  const rH = (rW * rip.h) / rip.w;
  const snips = RUNS.flatMap((r) => r.snips);
  const jab = snips.some((s) => frame >= s && frame < s + 2) ? 16 : 0;
  const x = p.x + RIP_AXIS.x * jab;
  const y = p.y + RIP_AXIS.y * jab;
  const glintAt = snips.filter((s) => frame >= s + 1 && frame <= s + 3).map((s) => frame - s - 1)[0];
  return (
    <>
      <div style={{ position: "absolute", left: x - RIP_TIP.x * rW, top: y - RIP_TIP.y * rH, width: rW, height: rH, transformOrigin: `${RIP_TIP.x * rW}px ${RIP_TIP.y * rH}px`, transform: "rotate(15deg)" }}>
        <Img src={rip.src} style={{ width: "100%", height: "100%", transform: "scaleX(-1)", filter: "drop-shadow(0 16px 16px rgba(60,40,30,.42))" }} />
      </div>
      {glintAt !== undefined && (
        <svg width={10} height={10} style={{ position: "absolute", left: x - RIP_AXIS.x * 70, top: y - RIP_AXIS.y * 70, overflow: "visible" }}>
          <g transform={`scale(${1 - glintAt * 0.3}) rotate(${glintAt * 20})`}>
            <path d="M 0 -34 L 5 -5 L 34 0 L 5 5 L 0 34 L -5 5 L -34 0 L -5 -5 Z" fill="rgba(255,248,225,.95)" />
          </g>
        </svg>
      )}
    </>
  );
};

// --- the needle sews each placeholder, left to right
const NEEDLE_W = 210;
const Needle: React.FC<{ r: Run; frame: number }> = ({ r, frame }) => {
  const [a, b] = r.sew;
  if (frame < a || frame > b) return null;
  const n = NOTE[r.line];
  const nd = cut("prop-needle");
  const nH = (NEEDLE_W * nd.h) / nd.w;
  const k = clamp01((frame - a) / (b - a));
  const px = NX + n.preW - 8 + ((n.phW ?? 280) + 20) * k;
  const py = lineTop(r.line) + 30 + (twos(frame) % 4 === 0 ? 14 : -10);
  return <Img src={nd.src} style={{ position: "absolute", left: px - 0.038 * NEEDLE_W, top: py - 0.973 * nH, width: NEEDLE_W, height: nH, filter: "drop-shadow(0 12px 12px rgba(60,40,30,.38))" }} />;
};

// --- the coral thread leaving a name, towards the lens (the film's one smooth move)
type V = { x: number; y: number };
const bez = (p: V[], t: number): V => {
  const u = 1 - t;
  return {
    x: u * u * u * p[0].x + 3 * u * u * t * p[1].x + 3 * u * t * t * p[2].x + t * t * t * p[3].x,
    y: u * u * u * p[0].y + 3 * u * u * t * p[1].y + 3 * u * t * t * p[2].y + t * t * t * p[3].y,
  };
};
const bezD = (p: V[], t: number): V => {
  const u = 1 - t;
  return {
    x: 3 * u * u * (p[1].x - p[0].x) + 6 * u * t * (p[2].x - p[1].x) + 3 * t * t * (p[3].x - p[2].x),
    y: 3 * u * u * (p[1].y - p[0].y) + 6 * u * t * (p[2].y - p[1].y) + 3 * t * t * (p[3].y - p[2].y),
  };
};
function ribbon(p: V[], w0: number, w1: number, n = 44) {
  const L: string[] = [];
  const R: string[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const P = bez(p, t);
    const D = bezD(p, t);
    const len = Math.hypot(D.x, D.y) || 1;
    const nx = -D.y / len;
    const ny = D.x / len;
    const hw = (w0 + (w1 - w0) * Math.pow(t, 1.6)) / 2;
    L.push(`${(P.x + nx * hw).toFixed(1)},${(P.y + ny * hw).toFixed(1)}`);
    R.push(`${(P.x - nx * hw).toFixed(1)},${(P.y - ny * hw).toFixed(1)}`);
  }
  return `M ${L.join(" L ")} L ${R.reverse().join(" L ")} Z`;
}

const Thread: React.FC<{ r: Run; frame: number }> = ({ r, frame }) => {
  const [a, b] = r.pull;
  const whip = r.big ? 5 : 3;
  if (frame < a || frame > b + whip) return null;
  const n = NOTE[r.line];
  const k = clamp01((frame - a) / (b - a));
  const e = 1 - Math.pow(1 - k, 2);
  const sa = NX + secStart(n);
  const sb = NX + secEnd(n);
  const A: V = { x: sa + (sb - sa) * (1 - k), y: midY(r.line) };
  const far: V = r.big ? { x: -240, y: 190 } : { x: sb - 520, y: midY(r.line) - 420 };
  const s0: V = { x: A.x - 40, y: A.y - 50 };
  const E: V = { x: s0.x + (far.x - s0.x) * e, y: s0.y + (far.y - s0.y) * e };
  const P1: V = { x: A.x - 60, y: A.y - (r.big ? 320 : 200) * Math.max(0.2, k) };
  const P2: V = { x: E.x + (r.big ? 420 : 220) * k, y: E.y - (r.big ? 200 : 120) * k };
  let pts = [A, P1, P2, E];
  let op = 1;
  if (frame > b) {
    const l = frame - b;
    pts = pts.map((p, i) => ({ x: p.x - 150 * l * (i === 0 ? 1.6 : 1), y: p.y - 70 * l * (i === 0 ? 2.4 : 1) }));
    op = 1 - l / (whip + 1);
  }
  const w1 = 7 + (r.big ? 44 : 18) * e;
  const d = ribbon(pts, 7, w1);
  const c = `M ${pts[0].x} ${pts[0].y} C ${pts[1].x} ${pts[1].y}, ${pts[2].x} ${pts[2].y}, ${pts[3].x} ${pts[3].y}`;
  return (
    <svg width={10} height={10} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", opacity: op }}>
      <path d={d} fill="rgba(90,30,20,.26)" transform="translate(6 12)" style={{ filter: "blur(4px)" }} />
      <path d={d} fill={C.coral} />
      <path d={c} fill="none" stroke="rgba(255,214,190,.55)" strokeWidth={2 + 5 * e} strokeDasharray={`${10 + 14 * e} ${8 + 10 * e}`} strokeLinecap="round" />
    </svg>
  );
};

/** The page, its stitched lines and (when `tools`) the ripper, needle and thread, in the page's own box. */
export const PageContent: React.FC<{ frame: number; tools?: boolean }> = ({ frame, tools }) => {
  const page = cut("prop-blank-page");
  const ph = (PAGE.w * page.h) / page.w;
  return (
    <>
      <Img src={page.src} style={{ position: "absolute", left: 0, top: 0, width: PAGE.w, height: ph }} />
      {NOTE.map((_, i) => (
        <NoteLineView key={i} i={i} frame={frame} />
      ))}
      {tools && (
        <>
          <Ripper frame={frame} />
          {RUNS.map((r, i) => (
            <Needle key={i} r={r} frame={frame} />
          ))}
          {RUNS.map((r, i) => (
            <Thread key={i} r={r} frame={frame} />
          ))}
        </>
      )}
    </>
  );
};

const Macro: React.FC<{ frame: number }> = ({ frame }) => {
  const page = cut("prop-blank-page");
  const ph = (PAGE.w * page.h) / page.w;
  const push = twos(frame - T.ecu) / (T.jar - T.ecu);
  return (
    <>
      <Wardrobe frame={frame} blur={14} scale={1.9 * (1 + 0.012 * push)} dx={165} dy={374} />
      <AbsoluteFill style={{ transform: `scale(${1 + 0.035 * push})`, transformOrigin: "500px 900px" }}>
        <div style={{ position: "absolute", left: PAGE.left, top: PAGE.top, width: PAGE.w, height: ph, transform: "rotate(-1.5deg)", filter: "drop-shadow(0 30px 40px rgba(80,50,40,.35))" }}>
          <PageContent frame={frame} tools />
        </div>
      </AbsoluteFill>
    </>
  );
};

// ------------------------------------------------------------- the jar and the hook

const JAR = { x: 540, bottom: 1585, w: 600 };
function jarGeom() {
  const sealed = cut("prop-jar-sealed");
  const body = cut("prop-jar-body");
  const lid = cut("prop-jar-lid");
  const jw = JAR.w;
  const sH = (jw * sealed.h) / sealed.w;
  const bH = (jw * body.h) / body.w;
  return { sealed, body, lid, jw, sH, bH, left: JAR.x - jw / 2, sTop: JAR.bottom - 0.969 * sH, bTop: JAR.bottom - 0.966 * bH };
}

function jarStrain(frame: number) {
  let lift = 0;
  let tilt = 0;
  if (frame >= T.pull2[0] && frame < T.slip) {
    const l = frame - T.pull2[0];
    const ramp = Math.min(1, l / 6);
    lift = ramp * (7 + 2.5 * Math.sin(l * 1.9));
    tilt = ramp * (1.1 + 0.3 * Math.sin(l * 2.3));
  }
  if (frame >= T.slip && frame < T.slip + 12) {
    const l = frame - T.slip;
    const amp = Math.exp(-l / 2.2) * Math.cos(l * 1.7);
    lift = 8 * Math.max(0, amp);
    tilt = 1.2 * amp;
  }
  return { lift, tilt };
}

const HOOK_W = 173;
function hookGeom() {
  const g = jarGeom();
  const hk = cut("prop-hook");
  const hh = (HOOK_W * hk.h) / hk.w;
  const twine = { x: g.left + 0.86 * g.jw, y: g.sTop + 0.27 * g.sH };
  return { hk, hh, twine, left: twine.x - 0.4 * HOOK_W, top: twine.y - 0.86 * hh };
}

function hookState(frame: number, fps: number): { dy: number; rot: number } | null {
  if (frame < T.hook || frame > T.hookOut + 26) return null;
  const down = springTrack({ frames: 40, fps, from: -1000, to: 0, period: 0.45, damping: 0.62 });
  let dy = down[Math.min(39, frame - T.hook)];
  let rot = 0;
  if (frame >= T.pull2[0] && frame < T.slip) dy = -jarStrain(frame).lift - 3 + (frame % 2 ? 2 : -2);
  if (frame >= T.slip) {
    const l = frame - T.slip;
    const up = springTrack({ frames: 40, fps, from: 0, to: -330, period: 0.5, damping: 0.55 });
    dy = up[Math.min(39, l)];
    rot = 9 * Math.exp(-l / 8) * Math.sin(l * 0.55);
  }
  if (frame >= T.hookOut) {
    const l = frame - T.hookOut;
    dy -= l * l * 2.6 + l * 4;
  }
  return { dy, rot };
}

const AnswerCard: React.FC = () => (
  <FeltTag w={230} tone="mint" s={0.9} pad={15}>
    {[0.92, 0.7, 0.84].map((wk, i) => (
      <div key={i} style={{ height: 0, borderTop: "7px dashed rgba(22,63,52,.62)", width: `${wk * 100}%`, margin: "11px auto" }} />
    ))}
  </FeltTag>
);

/** Where the answer card is: sliding out from under the lid, hopping onto the hook, then hanging from it. */
function cardState(frame: number, fps: number): { x: number; y: number; rot: number; behind: boolean } | null {
  if (frame < T.card) return null;
  const g = jarGeom();
  const hg = hookGeom();
  const hs = hookState(frame, fps);
  const bend = { x: hg.twine.x, y: hg.twine.y + (hs ? hs.dy : -2000) };
  const l = frame - T.card;
  const y0 = g.sTop + 0.22 * g.sH;
  if (l < 3) return { x: hg.twine.x - 70 + 46 * l, y: y0 + 6, rot: -4, behind: l < 2 };
  if (frame < T.cardOn) {
    const t = (frame - (T.card + 3)) / (T.cardOn - (T.card + 3));
    const from = { x: hg.twine.x + 70, y: y0 };
    return { x: from.x + (bend.x - from.x) * t, y: from.y + (bend.y - 14 - from.y) * t - 120 * 4 * t * (1 - t), rot: -4 + 10 * t, behind: false };
  }
  if (!hs) return null;
  const s = frame - T.cardOn;
  return { x: bend.x, y: bend.y - 14, rot: hs.rot + 6 * Math.exp(-s / 6) * Math.sin(s * 0.9), behind: false };
}

const CardAt: React.FC<{ st: { x: number; y: number; rot: number } }> = ({ st }) => (
  <div style={{ position: "absolute", left: st.x - 115, top: st.y, width: 230, transformOrigin: "115px 0px", transform: `rotate(${st.rot}deg)` }}>
    <AnswerCard />
  </div>
);

/** The sleeping soul in the jar opens one eye at the hook, then shuts it. */
const SleeperEye: React.FC<{ frame: number }> = ({ frame }) => {
  const [a, b] = T.eye;
  if (frame < a || frame > b) return null;
  const l = frame - a;
  const dur = b - a;
  const open = l < 3 ? l / 3 : l > dur - 3 ? (dur - l) / 3 : 1;
  const blink = 1 - clamp01(open);
  return (
    <>
      <div style={{ position: "absolute", left: "45.4%", top: "53.4%", width: "6.2%", height: "4.2%", borderRadius: "50%", background: "radial-gradient(closest-side, rgba(255,236,206,1), rgba(255,236,206,.85) 60%, rgba(255,236,206,0))", opacity: 1 - blink * 0.85 }} />
      <Eyes id="jar-eye" eyes={[{ cx: 0.483, cy: 0.556, rx: 0.02, ry: 0.016, rot: 0 }]} w={906} h={1372} gx={0.4} gy={-0.9} blink={blink} glint={0.9} />
    </>
  );
};

export const JarShot: React.FC<{ frame: number }> = ({ frame }) => {
  const { fps } = useVideoConfig();
  const g = jarGeom();
  const hg = hookGeom();
  const { lift, tilt } = jarStrain(frame);
  const sealedK = clamp01((frame - T.seal) / 4);
  const lidDrop = frame >= T.lid ? springTrack({ frames: 24, fps, from: -560, to: 0, period: 0.28, damping: 0.55 })[Math.min(23, frame - T.lid)] : null;
  const lidW = 0.72 * g.jw;
  const lidH = (lidW * g.lid.h) / g.lid.w;
  const scrollK = clamp01((frame - T.scroll) / 6);
  const hs = hookState(frame, fps);
  const card = cardState(frame, fps);
  const glow = frame >= T.seal ? Math.max(0, 1 - Math.abs(frame - T.seal - 2) / (frame < T.seal + 2 ? 2 : 12)) : 0;
  const baseY = g.sTop + 0.955 * g.sH;
  const stitchN = clamp01((frame - T.seal - 2) / 12);
  const anchorN = clamp01((frame - T.seal - 6) / 8);
  return (
    <AbsoluteFill>
      {/* floor shadow */}
      <div style={{ position: "absolute", left: JAR.x - g.jw * 0.44, top: JAR.bottom - 30, width: g.jw * 0.88, height: 62, borderRadius: "50%", background: "radial-gradient(closest-side, rgba(70,40,34,.5), rgba(70,40,34,0))", filter: "blur(5px)" }} />
      {/* the rolled page falls in (drawn behind the jar, so the jar swallows it) */}
      {frame >= T.scroll && frame < T.lid + 2 && (
        <div
          style={{
            position: "absolute",
            left: JAR.x - 42,
            top: -320 + scrollK * scrollK * (g.bTop + 140 + 320),
            width: 84,
            height: 290,
            borderRadius: "42px / 18px",
            transform: `rotate(${6 - 6 * scrollK}deg) scaleY(${scrollK < 1 ? 1.08 : 1})`,
            background: "linear-gradient(90deg, #cdb38c 0%, #f3e4c9 22%, #fff8ee 48%, #ecdcc0 74%, #c9ad85 100%)",
            boxShadow: "0 10px 18px rgba(80,50,40,.3)",
          }}
        >
          <div style={{ position: "absolute", left: -2, right: -2, top: 120, height: 16, background: C.coral, borderRadius: 6 }} />
          <div style={{ position: "absolute", left: 18, right: 18, top: 6, height: 22, borderRadius: "50%", border: "3px solid rgba(160,130,95,.6)" }} />
        </div>
      )}
      {card?.behind && <CardAt st={card} />}

      {/* the jar: open body + falling lid, then the sealed jar (cross-fade on the seal) */}
      <div style={{ position: "absolute", left: 0, top: 0, width: 1080, height: 1920, transformOrigin: `${JAR.x}px ${JAR.bottom}px`, transform: `translateY(${-lift}px) rotate(${tilt}deg)` }}>
        {sealedK < 1 && (
          <>
            <Img src={g.body.src} style={{ position: "absolute", left: g.left, top: g.bTop, width: g.jw, height: g.bH }} />
            {lidDrop !== null && <Img src={g.lid.src} style={{ position: "absolute", left: JAR.x - lidW / 2, top: g.bTop - 81 + lidDrop, width: lidW, height: lidH }} />}
          </>
        )}
        {sealedK > 0 && (
          <div style={{ position: "absolute", left: g.left, top: g.sTop, width: g.jw, height: g.sH, opacity: sealedK }}>
            <Img src={g.sealed.src} style={{ width: "100%", height: "100%" }} />
            <div style={{ position: "absolute", left: "28%", top: "45%", width: "44%", height: "36%", borderRadius: "50%", background: "radial-gradient(closest-side, rgba(255,200,120,.35), rgba(255,200,120,0))", mixBlendMode: "screen", opacity: 0.6 + 0.4 * Math.sin(frame / 9) }} />
            <SleeperEye frame={frame} />
            {/* a ring of coral stitches sews the lid on */}
            <svg width={g.jw} height={g.sH} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
              {Array.from({ length: Math.round(stitchN * 12) }).map((_, i) => {
                const th = (Math.PI * (12 + (i * 156) / 11)) / 180;
                const px = g.jw * 0.5 + g.jw * 0.34 * Math.cos(th);
                const py = g.sH * 0.195 + 12 * Math.sin(th);
                return <line key={i} x1={px - 8} y1={py - 26} x2={px + 8} y2={py + 26} stroke={C.coral} strokeWidth={7} strokeLinecap="round" />;
              })}
            </svg>
          </div>
        )}
      </div>
      {/* cross-stitches pin the jar to the floor: they stretch when the hook pulls */}
      {anchorN > 0 && (
        <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
          {[0.27, 0.42, 0.58, 0.73].slice(0, Math.round(anchorN * 4)).map((fx, i) => {
            const x = g.left + fx * g.jw;
            const yt = baseY - 16 - lift;
            const yb = baseY + 18;
            return (
              <g key={i} stroke={C.coral} strokeWidth={7} strokeLinecap="round">
                <line x1={x - 12} y1={yt} x2={x + 12} y2={yb} />
                <line x1={x + 12} y1={yt} x2={x - 12} y2={yb} />
              </g>
            );
          })}
        </svg>
      )}
      {/* the soul glows up as the jar seals */}
      {glow > 0 && <div style={{ position: "absolute", left: JAR.x - 420, top: g.sTop + 0.55 * g.sH - 420, width: 840, height: 840, borderRadius: "50%", background: `radial-gradient(closest-side, rgba(255,222,160,${0.8 * glow}), rgba(255,222,160,0))`, mixBlendMode: "screen" }} />}

      {/* the hook on its line */}
      {hs && (
        <div style={{ position: "absolute", left: 0, top: 0, width: 1080, height: 1920, transformOrigin: `${hg.left + 0.92 * HOOK_W}px ${hg.top + 0.02 * hg.hh + hs.dy}px`, transform: `rotate(${hs.rot}deg)` }}>
          <div style={{ position: "absolute", left: hg.left + 0.92 * HOOK_W - 1.5, top: -400, width: 3, height: hg.top + 0.02 * hg.hh + hs.dy + 400, background: "rgba(90,70,60,.65)" }} />
          <Img src={hg.hk.src} style={{ position: "absolute", left: hg.left, top: hg.top + hs.dy, width: HOOK_W, height: hg.hh, filter: "drop-shadow(0 10px 12px rgba(60,40,30,.35))" }} />
        </div>
      )}
      {card && !card.behind && <CardAt st={card} />}
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------- the film

const Headline: React.FC<{ at: number; exitAt?: number }> = ({ at, exitAt }) => (
  <Hung at={at} x={40} y={236} w={1000} h={150} threads={2} seed="hl" swing={0.02} period={2.2} exitAt={exitAt} threadColor="rgba(91,74,110,.55)">
    <FeltHead text="Your notes have skeletons." size={112} color={C.night} accentFrom={3} accent={C.coral} />
  </Hung>
);

export const F2SkeletonsV: React.FC = () => {
  const frame = useCurrentFrame();
  const shot = frame < T.ecu ? "medium" : frame < T.jar ? "ecu" : frame < T.curtain ? "jar" : "end";
  const ck = curtainAmount(frame, T.curtain, T.open);
  // lights come up just ahead of the curtain, so the gap never shows a grey stage
  const dimK = interpolate(frame, [T.curtain, T.curtain + 10, T.open - 2, T.open + 5], [0, 0.86, 0.86, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const page = cut("prop-blank-page");
  const smallW = 400;
  const smallH = (smallW * page.h) / page.w;
  return (
    <AbsoluteFill style={{ background: C.cream, overflow: "hidden" }}>
      <Backdrop tone="cream" floorY={FLOOR_Y} glow={{ x: 0.3, y: 0.35 }} />
      {/* house lights down for the curtain call; the curtain hangs behind the wardrobe, down to the floor */}
      {dimK > 0 && <AbsoluteFill style={{ background: `rgba(28,17,41,${dimK})` }} />}
      {ck > 0 && (
        <div style={{ position: "absolute", left: 0, top: 0, width: 1080, height: FLOOR_Y, overflow: "hidden" }}>
          <Curtain close={ck} fmt="v" />
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 70, background: "linear-gradient(rgba(20,8,20,0), rgba(20,8,20,.6))" }} />
        </div>
      )}
      {dimK > 0 && (
        <div style={{ position: "absolute", left: -20, top: 1380, width: 1120, height: 320, borderRadius: "50%", background: `radial-gradient(closest-side, rgba(255,214,150,${0.45 * dimK}), rgba(255,214,150,0))`, mixBlendMode: "screen" }} />
      )}

      {(shot === "medium" || shot === "end") && <Wardrobe frame={frame} />}
      {shot === "ecu" && <Macro frame={frame} />}
      {shot === "jar" && <JarShot frame={frame} />}

      {/* the notes drop in front of the wardrobe: the same page, small */}
      {shot === "medium" && (
        <Hung at={T.pageDrop} x={150} y={1000} w={smallW} h={smallH} seed="page" swing={0.03} period={1.8}>
          <div style={{ width: PAGE.w, height: (PAGE.w * page.h) / page.w, transform: `scale(${smallW / PAGE.w})`, transformOrigin: "0 0", position: "relative", filter: "drop-shadow(0 30px 30px rgba(80,50,40,.35))" }}>
            <PageContent frame={0} />
          </div>
        </Hung>
      )}

      {/* the headline is already hanging on frame 1 */}
      {frame < T.ecu && <Headline at={-14} exitAt={T.pageDrop + 2} />}

      {/* lines */}
      <Surtitle at={T.ecu + 4} out={88} text="Sell your know-how. Not your clients." x={40} y={250} w={1000} size={52} />
      <Surtitle at={90} out={150} text="Done by your own agent, on your machine." x={40} y={250} w={1000} size={46} />
      <Surtitle at={T.hookCatch} out={194} text="Nobody can download your soul." x={40} y={250} w={1000} size={54} />
      <Surtitle at={T.card} out={T.curtain - 2} text="Agents get answers, one at a time." x={40} y={250} w={1000} size={52} />

      {/* curtain call */}
      {shot === "end" && frame < T.open + 8 && (
        <>
          <Hung at={T.e1} x={40} y={226} w={1000} h={134} threads={2} seed="e1" swing={0.015} period={2.3} exitAt={T.open - 4}>
            <FeltHead text="Sell your soul." size={132} color={C.cream} />
          </Hung>
          <Hung at={T.e2} x={40} y={360} w={1000} h={122} threads={2} seed="e2" swing={0.02} period={2.1} exitAt={T.open - 4}>
            <FeltHead text="Keep your secrets." size={120} color={C.amber} />
          </Hung>
          <Hung at={T.e3} x={300} y={496} w={480} h={96} seed="e3" swing={0.03} period={1.8} exitAt={T.open - 4} hideThreads dropFrom={500}>
            <FeltTag w={480} tone="cream" s={1.1} pad={16}>
              <div style={{ fontFamily: FONT_MONO, fontWeight: 700, fontSize: 40, color: C.night }}>sellyoursoul.dev</div>
            </FeltTag>
          </Hung>
          {frame >= T.e3 + 8 && frame < T.open + 2 && (
            <div style={{ position: "absolute", left: 40, top: 1394, width: 1000, textAlign: "center", fontFamily: FONT_BODY, fontWeight: 800, fontSize: 33, color: C.cream, textShadow: "0 2px 6px rgba(20,6,20,.85), 0 0 18px rgba(20,6,20,.6)" }}>
              Read the prompt before you paste it.
            </div>
          )}
        </>
      )}

      {/* the loop seam: frame 335 leads into frame 0 */}
      {frame >= T.loopHL && <Headline at={T.loopHL} />}

      <Finish tone={dimK > 0.4 ? "night" : "cream"} vignette={0.32 + 0.25 * dimK} grain={0.12} />

      {/* sound (every effect file is peak-normalized to -1 dBFS) */}
      <Sfx src="creak.mp3" at={0} trim={20} volume={0.5} dur={40} />
      <Sfx src="shh.mp3" at={10} volume={0.55} dur={30} />
      <Music src="f2-15a.mp3" from={6} volume={0.5} fadeOutAt={F2_V_FRAMES - 16} fadeOut={14} duck={[[62, 76]]} />
      <Sfx src="zip.mp3" at={T.pageDrop} volume={0.3} />
      <Sfx src="pizz.mp3" at={T.pageDrop + 5} volume={0.4} rate={0.9} />
      {RUNS.map((r, i) => (
        <React.Fragment key={i}>
          {r.snips.map((s) => (
            <Sfx key={s} src="seamripper.mp3" at={s - 10} volume={r.big ? 0.55 : 0.42} dur={16} rate={1} />
          ))}
          <Sfx src="threadpull.mp3" at={r.pull[0] - (r.big ? 4 : 2)} volume={r.big ? 0.7 : 0.45} dur={r.big ? 30 : 10} rate={r.big ? 1 : 1.7} />
          <Sfx src="stamp.mp3" at={r.patch + 2} volume={0.35} rate={0.8} dur={14} />
          <Sfx src="needle.mp3" at={r.sew[0] - 2} volume={0.42} dur={r.big ? 18 : 8} rate={r.big ? 1 : 1.35} />
        </React.Fragment>
      ))}
      <Sfx src="zip.mp3" at={T.scroll - 1} volume={0.3} rate={1.2} />
      <Sfx src="jarlid.mp3" at={T.lid + 3} volume={0.5} />
      <Sfx src="bonk.mp3" at={T.lid + 3} volume={0.18} rate={0.6} />
      <Sfx src="bell.mp3" at={T.seal} volume={0.12} rate={1.5} />
      <Sfx src="needle.mp3" at={T.seal + 2} volume={0.32} dur={16} rate={1.5} />
      <Sfx src="zip.mp3" at={T.hook} volume={0.28} rate={0.8} />
      <Sfx src="fishingline.mp3" at={T.pull2[0] - 1} volume={0.55} dur={40} />
      <Sfx src="bonk.mp3" at={T.slip + 1} volume={0.25} rate={0.7} />
      <Sfx src="cardslide.mp3" at={T.card - 10} volume={0.5} dur={24} />
      <Sfx src="bell.mp3" at={T.cardOn} volume={0.36} />
      <Sfx src="zip.mp3" at={T.hookOut} volume={0.26} rate={1.3} />
      <Sfx src="curtain.mp3" at={T.curtain - 2} volume={0.42} />
      <Sfx src="pizz.mp3" at={T.e1 + 5} volume={0.5} rate={0.75} />
      <Sfx src="pizz.mp3" at={T.e2 + 5} volume={0.5} rate={1.12} />
      <Sfx src="pizz.mp3" at={T.e3 + 5} volume={0.55} rate={1.0} />
      <Sfx src="curtain.mp3" at={T.open} volume={0.22} rate={1.25} />
      <Sfx src="creak.mp3" at={T.crack} trim={20} volume={0.42} dur={8} />
    </AbsoluteFill>
  );
};

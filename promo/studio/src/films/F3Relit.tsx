import React from "react";
import { AbsoluteFill, Img, Sequence, Audio, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Badge } from "../components/FeltUI";
import { Puppet } from "../components/Puppet";
import { cut } from "../lib/assets";
import { ensureFonts } from "../lib/fonts";
import { onN } from "../lib/physics";
import { C, FONT_BODY, FONT_MONO } from "../lib/tokens";
import layers from "../../public/gen/relit-layers.json";
import { Curtain, FeltHead, FeltTag, Finish, Hung, Music, Sfx, Surtitle, TagText, curtainAmount } from "./kit";

ensureFonts();

// Film 3, "Relit" (why ask). The answer text is the prototype's demo answer for The Lightkeeper
// (design/round-2/landing/assets/js/souls-data.js), quoted with visible trims. When the real soul
// is live, replace LINES with its real answer and the badge with its real status; nothing else changes.
export const F3_V_FRAMES = 336;

export const LINES = [
  "“…set it 15 to 25 minutes after sunset, not at night.”",
  "“The sky should still be brighter than the facade.”",
  "“Don’t light every room: three or four lit windows read as a home…”",
];
export const BADGE: "demo" | "verified" = "demo";
export const CREDIT_LINE = "Sample answer from a demo soul. We did the clicking.";

// beats (frames, 24 fps, 12 per beat)
const T = {
  lk: 26,
  qExit: 36,
  ask: 36,
  strip1: 70,
  sky: [82, 110] as const,
  humEnd: 86,
  strip2: 116,
  rest: [122, 150] as const,
  strip3: 156,
  wins: [166, 178, 190, 202],
  seamIn: [212, 224] as const,
  seamOut: [246, 256] as const,
  price: 214,
  lkExit: 206,
  curtain: 258,
  lkEnd: 262,
  e1: 274,
  e2: 286,
  e3: 298,
  open: 318,
  loop: 334,
};

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const stepK = (frame: number, [a, b]: readonly [number, number]) => ease((onN(frame, 2) - a) / (b - a));

/** When the answer relights the set (frames). */
export type RelitTiming = { sky: readonly [number, number]; rest: readonly [number, number]; wins: readonly number[]; open: number };

/** The relit set: wrong plate with dusk layers switched on by the answer. */
export const RelitPlate: React.FC<{ fmt: "v" | "h"; frame: number; seamX?: number; scale?: number; origin?: [number, number]; tm?: RelitTiming }> = ({ fmt, frame, seamX, scale = 1, origin = [0.5, 0.5], tm = T }) => {
  const { width, height } = useVideoConfig();
  const L = (layers as any)[fmt];
  const skyK = frame >= tm.open ? 0 : stepK(frame, tm.sky);
  const restK = frame >= tm.open ? 0 : stepK(frame, tm.rest);
  const winK = tm.wins.map((w) => (frame >= tm.open ? 0 : frame >= w ? Math.min(1, (frame - w + 1) / 2) : 0));
  // the plate covers the frame (object-fit: cover), anchored to the bottom so the house stays in view
  const k = Math.max(width / L.w, height / L.h);
  const pw = L.w * k;
  const ph = L.h * k;
  const px = (width - pw) / 2;
  const py = height - ph;
  const layer = (src: string, opacity: number, box?: { x: number; y: number; w: number; h: number }, key?: string) =>
    opacity > 0 ? (
      <Img
        key={key ?? src}
        src={staticFile(`gen/${src}`)}
        style={{ position: "absolute", left: px + (box ? box.x * pw : 0), top: py + (box ? box.y * ph : 0), width: box ? box.w * pw : pw, height: box ? box.h * ph : ph, opacity }}
      />
    ) : null;
  const dusk = (
    <>
      {layer(`relit-${fmt}-L-sky.webp`, skyK)}
      {layer(`relit-${fmt}-L-rest.webp`, restK)}
      {L.groups.map((g: any, i: number) => layer(`relit-${fmt}-g${i}.webp`, winK[i], g, "g" + i))}
      {/* a soft bloom as each window comes on */}
      {L.groups.map((g: any, i: number) => {
        const l = frame - tm.wins[i];
        if (l < 0 || l > 10 || frame >= tm.open) return null;
        const a = Math.exp(-l / 3) * 0.55;
        return (
          <div
            key={"b" + i}
            style={{
              position: "absolute",
              left: px + (g.x - g.w * 0.6) * pw,
              top: py + (g.y - g.h * 0.6) * ph,
              width: g.w * 2.2 * pw,
              height: g.h * 2.2 * ph,
              borderRadius: "50%",
              background: `radial-gradient(closest-side, rgba(255,190,110,${a}), rgba(255,190,110,0))`,
              mixBlendMode: "screen",
            }}
          />
        );
      })}
    </>
  );
  return (
    <AbsoluteFill style={{ transform: `scale(${scale})`, transformOrigin: `${origin[0] * 100}% ${origin[1] * 100}%` }}>
      <Img src={staticFile(`gen/relit-${fmt}-wrong.jpg`)} style={{ position: "absolute", left: px, top: py, width: pw, height: ph }} />
      {seamX === undefined ? (
        dusk
      ) : (
        // before (left of the seam) stays wrong; after (right of the seam) is the full dusk
        <div style={{ position: "absolute", left: seamX, top: 0, right: 0, bottom: 0, overflow: "hidden" }}>
          <div style={{ position: "absolute", left: -seamX, top: 0, width, height }}>
            <Img src={staticFile(`gen/relit-${fmt}-dusk.jpg`)} style={{ position: "absolute", left: px, top: py, width: pw, height: ph }} />
          </div>
        </div>
      )}
      {seamX !== undefined && <Seam x={seamX} />}
    </AbsoluteFill>
  );
};

/** A stitched seam line: the before/after wipe. */
export const Seam: React.FC<{ x: number }> = ({ x }) => {
  const { height } = useVideoConfig();
  return (
    <div style={{ position: "absolute", left: x - 7, top: 0, width: 14, height }}>
      <div style={{ position: "absolute", left: 5, top: 0, width: 4, height, background: "rgba(251,241,225,.9)", boxShadow: "0 0 8px rgba(0,0,0,.6)" }} />
      <svg width={14} height={height} style={{ position: "absolute", left: 0, top: 0 }}>
        <line x1={7} y1={0} x2={7} y2={height} stroke={C.coral} strokeWidth={6} strokeDasharray="14 12" strokeLinecap="round" />
      </svg>
    </div>
  );
};

export const F3RelitV: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const lk = cut("soul-lightkeeper");
  const lkW = 400;
  const lkH = (lkW * lk.h) / lk.w;

  // seam position: the "before" part grows from the left edge to half the frame, holds, then shrinks back
  let seamX: number | undefined;
  if (frame >= T.seamIn[0] && frame < T.seamOut[1]) {
    if (frame < T.seamIn[1]) seamX = width * 0.5 * ease((frame - T.seamIn[0]) / (T.seamIn[1] - T.seamIn[0]));
    else if (frame < T.seamOut[0]) seamX = width * 0.5;
    else seamX = width * 0.5 * (1 - ease((frame - T.seamOut[0]) / (T.seamOut[1] - T.seamOut[0])));
  }

  // The Lightkeeper's gaze: down at the house, then at each window as it lights
  let gx = -0.6,
    gy = 0.7;
  T.wins.forEach((w, i) => {
    if (frame >= w - 2) {
      const g = (layers as any).v.groups[i];
      gx = Math.max(-1, Math.min(1, ((g.x + g.w / 2) * width - 840) / 300));
      gy = 0.85;
    }
  });
  if (frame >= T.seamIn[0]) [gx, gy] = [-0.2, 0.3];

  const ck = curtainAmount(frame, T.curtain, T.open);
  const zoom = 1;

  return (
    <AbsoluteFill style={{ background: "#0a0610", overflow: "hidden" }}>
      <RelitPlate fmt="v" frame={frame} seamX={seamX} scale={zoom} origin={[0.5, 0.62]} />
      <Curtain close={ck} fmt="v" />

      {/* before / after labels */}
      {seamX !== undefined && frame >= T.seamIn[1] - 2 && frame < T.seamOut[0] + 2 && (
        <>
          <Label x={60} y={1330} text="Before." />
          <Label x={width / 2 + 40} y={1330} text="After." />
        </>
      )}

      {/* the hook: a question tag falls into the black sky */}
      <Hung at={-1} x={110} y={360} w={860} h={210} seed="hook" dropFrom={330} swing={0.03} period={2} exitAt={T.qExit}>
        <FeltTag w={860} tone="cream" s={1.25}>
          <TagText text="What’s wrong with this picture?" size={78} color={C.night} />
        </FeltTag>
      </Hung>

      {/* The Lightkeeper, lowered into the sky; its label carries its honest status */}
      {frame < T.lkExit + 14 && (
        <Hung at={T.lk} x={640} y={250} w={lkW} h={lkH} seed="lk" swing={0.04} period={2.1} exitAt={T.lkExit} threadTop={-60}>
          <Puppet name="soul-lightkeeper" x={lkW / 2} y={lkH} width={lkW} gx={gx} gy={gy} blinkSeed="lk" />
          <div style={{ position: "absolute", left: -60, top: lkH - 14, width: lkW + 120, display: "flex", justifyContent: "center" }}>
            <FeltTag w={420} tone="cream" s={1.05} pad={16} eyelet={false}>
              <TagText text="The Lightkeeper" size={50} color={C.night} />
              <div style={{ fontFamily: FONT_BODY, fontWeight: 800, fontSize: 24, color: C.mutedInk, marginTop: 2 }}>Architectural visualisation</div>
              <div style={{ marginTop: 8 }}>
                <Badge kind={BADGE} s={1.25} />
              </div>
            </FeltTag>
          </div>
        </Hung>
      )}

      <Surtitle at={T.ask} out={T.strip1 - 2} text="Ask an expert’s soul." x={40} y={720} w={560} size={52} align="left" />

      {/* the answer, one line at a time, each on its own felt strip */}
      {[T.strip1, T.strip2, T.strip3].map((at, i) => {
        const next = [T.strip2, T.strip3, T.seamIn[0]][i];
        return (
          <Hung key={i} at={at} x={40} y={300 + (i === 2 ? 0 : 0)} w={580} h={i === 2 ? 300 : 240} threads={2} seed={"s" + i} swing={0.02} period={2.2} exitAt={next - 4}>
            <FeltTag w={580} tone="cream" s={1.05} pad={22} eyelet={false} style={{ textAlign: "left" }}>
              <div style={{ fontFamily: FONT_BODY, fontWeight: 800, fontSize: 40, lineHeight: 1.25, color: C.night }}>{LINES[i]}</div>
            </FeltTag>
          </Hung>
        );
      })}

      {/* the price, said as a price */}
      {frame >= T.price && frame < T.curtain + 6 && (
        <>
          <Hung at={T.price} x={90} y={300} w={900} h={150} threads={2} seed="p" swing={0.015} period={2.3} exitAt={T.curtain - 2}>
            <FeltHead text="5¢ an answer." size={150} color={C.cream} accentFrom={1} accent={C.amber} />
          </Hung>
          {frame >= T.price + 8 && (
            <div style={{ position: "absolute", left: 60, top: 520, width: 960, textAlign: "center", fontFamily: FONT_BODY, fontWeight: 800, fontSize: 34, color: C.cream, textShadow: "0 2px 8px rgba(0,0,0,.8)" }}>
              {CREDIT_LINE}
            </div>
          )}
        </>
      )}

      {/* end card */}
      {frame >= T.curtain + 4 && frame < T.open + 8 && (
        <>
          <Hung at={T.lkEnd} x={540 - 230} y={640} w={460} h={(460 * lk.h) / lk.w} seed="lk2" swing={0.03} period={2.2} exitAt={T.open - 4}>
            <Puppet name="soul-lightkeeper" x={230} y={(460 * lk.h) / lk.w} width={460} gx={0} gy={0.25} blinkSeed="lk2" />
          </Hung>
          <Hung at={T.e1} x={40} y={272} w={1000} h={140} threads={2} seed="e1" swing={0.015} period={2.3} exitAt={T.open - 4}>
            <FeltHead text="Search reads." size={140} color={C.cream} />
          </Hung>
          <Hung at={T.e2} x={40} y={420} w={1000} h={140} threads={2} seed="e2" swing={0.02} period={2.1} exitAt={T.open - 4}>
            <FeltHead text="Souls answer." size={140} color={C.amber} />
          </Hung>
          <Hung at={T.e3} x={300} y={1282} w={480} h={100} seed="e3" swing={0.03} period={1.8} exitAt={T.open - 4} hideThreads dropFrom={420}>
            <FeltTag w={480} tone="cream" s={1.1} pad={16}>
              <div style={{ fontFamily: FONT_MONO, fontWeight: 700, fontSize: 40, color: C.night }}>sellyoursoul.dev</div>
            </FeltTag>
          </Hung>
          {frame >= T.e3 + 8 && frame < T.open + 2 && (
            <div style={{ position: "absolute", left: 40, top: 1394, width: 1000, textAlign: "center", fontFamily: FONT_BODY, fontWeight: 800, fontSize: 33, color: C.cream, textShadow: "0 2px 6px rgba(20,6,20,.8)" }}>
              The first $1 is on the house: 20 questions.
            </div>
          )}
        </>
      )}

      {/* loop seam: frame 335 equals frame 0 */}
      {frame >= T.loop && (
        <Hung at={T.loop} x={110} y={360} w={860} h={210} seed="hook" dropFrom={330} swing={0.03} period={2}>
          <FeltTag w={860} tone="cream" s={1.25}>
            <TagText text="What’s wrong with this picture?" size={78} color={C.night} />
          </FeltTag>
        </Hung>
      )}

      <Finish vignette={0.5} grain={0.12} />

      {/* sound */}
      <Sequence from={0} durationInFrames={T.humEnd} layout="none">
        <Audio src={staticFile("audio/hum.mp3")} volume={0.3} />
      </Sequence>
      <Sequence from={T.open + 2} durationInFrames={F3_V_FRAMES - T.open - 2} layout="none">
        <Audio src={staticFile("audio/hum.mp3")} volume={(f) => Math.min(0.3, f / 8)} />
      </Sequence>
      <Sfx src="zip.mp3" at={0} volume={0.32} />
      <Sfx src="pizz.mp3" at={4} volume={0.45} rate={0.8} />
      <Sfx src="zip.mp3" at={T.lk} volume={0.28} />
      <Sfx src="pizz.mp3" at={T.lk + 5} volume={0.42} rate={1.0} />
      {[T.strip1, T.strip2, T.strip3].map((a, i) => (
        <React.Fragment key={i}>
          <Sfx src="zip.mp3" at={a} volume={0.26} rate={1.1} />
          <Sfx src="pizz.mp3" at={a + 5} volume={0.4} rate={1.12 + i * 0.12} />
        </React.Fragment>
      ))}
      <Sequence from={T.humEnd} durationInFrames={150} layout="none">
        <Audio src={staticFile("audio/dusk.mp3")} volume={(f) => Math.min(0.08, f / 60)} />
      </Sequence>
      <Music src="f3-15a.mp3" from={T.humEnd} volume={0.45} fadeOutAt={F3_V_FRAMES - 22} fadeOut={20} />
      {T.wins.map((w, i) => (
        <Sfx key={"w" + i} src="switch.mp3" at={w} volume={0.5} rate={1 + i * 0.03} />
      ))}
      <Sfx src="threadpull.mp3" at={T.seamIn[0]} volume={0.38} />
      <Sfx src="threadpull.mp3" at={T.seamOut[0]} volume={0.32} rate={1.2} />
      <Sfx src="zip.mp3" at={T.price} volume={0.28} />
      <Sfx src="bell.mp3" at={T.price + 5} volume={0.32} />
      <Sfx src="curtain.mp3" at={T.curtain - 2} volume={0.4} />
      <Sfx src="pizz.mp3" at={T.e1 + 5} volume={0.48} rate={0.75} />
      <Sfx src="pizz.mp3" at={T.e2 + 5} volume={0.48} rate={1.12} />
      <Sfx src="pizz.mp3" at={T.e3 + 5} volume={0.52} rate={1.0} />
      <Sfx src="curtain.mp3" at={T.open} volume={0.22} rate={1.25} />
      <Sfx src="switch.mp3" at={T.open + 2} volume={0.4} rate={0.9} />
      <Sfx src="zip.mp3" at={T.loop - 1} volume={0.32} />
    </AbsoluteFill>
  );
};

export const Label: React.FC<{ x: number; y: number; text: string }> = ({ x, y, text }) => (
  <div style={{ position: "absolute", left: x, top: y }}>
    <FeltTag w={300} tone="night" s={1} pad={14} eyelet={false}>
      <TagText text={text} size={64} color={C.cream} />
    </FeltTag>
  </div>
);

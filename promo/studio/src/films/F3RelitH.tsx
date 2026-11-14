import React from "react";
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Puppet } from "../components/Puppet";
import { AskBox, BulbMeter, SoulTag } from "../components/SiteUI";
import { animFrame, cut } from "../lib/assets";
import { ensureFonts } from "../lib/fonts";
import { C, FONT_BODY, FONT_MONO } from "../lib/tokens";
import layers from "../../public/gen/relit-layers.json";
import { BADGE, CREDIT_LINE, LINES, Label, RelitPlate, RelitTiming } from "./F3Relit";
import { Curtain, FeltHead, FeltTag, Finish, Hung, Music, Sfx, Surtitle, TagText, curtainAmount } from "./kit";

ensureFonts();

// Film 3, "Relit", 16:9 cut: 30 s at 24 fps. The wide arch-viz frame, with the 20 credit bulbs as
// the stage's footlights. Audit rules: every soul is a "Demo soul"; the "Ask for 5¢" patch is never
// pressed and no bulb goes out (no purchase is shown); the MCP-address beat is cut until it answers.
export const F3_H_FRAMES = 720;
const W = 1920;
const SEAM_X = 689; // through the middle of the two big windows, so each reads half cold, half warm

const T = {
  qExit: 36,
  ball: 36, // the crystal ball rises behind the footlights
  ballClip: 40,
  ask: 48,
  soulsOut: 108,
  askBox: 120,
  askOut: 172,
  strip1: 180,
  humEnd: 196,
  strip2: 228,
  strip3: 276,
  seamIn: [338, 350] as const,
  seamOut: [398, 410] as const,
  price: 350,
  rush: 420,
  judge: 504,
  lkExit: 576,
  curtain: 588,
  lkEnd: 596,
  e1: 606,
  e2: 618,
  e3: 630,
  small: 642,
};
const TM: RelitTiming = { sky: [192, 220], rest: [234, 262], wins: [288, 300, 312, 324], open: 99999 };

const SUMMON = [
  { id: "soul-golden-hour", name: "Golden Hour", trade: "Product photography", cx: 700, w: 270, y: 96, at: 60 },
  { id: "soul-bevel", name: "Bevel", trade: "Hard-surface 3D modelling", cx: 1085, w: 270, y: 96, at: 72 },
  { id: "soul-lightkeeper", name: "The Lightkeeper", trade: "Architectural visualisation", cx: 1500, w: 330, y: 70, at: 84 },
] as const;

const RUSH = "“Treat it as a rush. … Add 50%, as its own line on the quote: clients accept a rush fee they can see.”";
const QUESTION = "A client wants a dusk exterior of a timber house in 3 days. What should I charge, and how do I stop it looking fake?";

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const twos = (f: number) => f - (((f % 2) + 2) % 2);

const CB = { x: 250, bottom: 1012, w: 330 };
const CrystalBall: React.FC<{ frame: number }> = ({ frame }) => {
  if (frame < T.ball || frame > T.soulsOut + 18) return null;
  const h = (CB.w * 1044) / 799;
  const rise = frame < T.ball + 8 ? (1 - twos(frame - T.ball) / 8) * 480 : 0;
  const sink = frame >= T.soulsOut ? Math.pow((frame - T.soulsOut) / 16, 2) * 540 : 0;
  const n = Math.min(49, Math.max(1, 1 + Math.floor((frame - T.ballClip) / 2)));
  const glow = 0.35 + 0.15 * Math.sin(frame / 5);
  return (
    <>
      <div style={{ position: "absolute", left: CB.x - 300, top: CB.bottom - h * 0.75 + rise + sink - 160, width: 600, height: 600, borderRadius: "50%", background: `radial-gradient(closest-side, rgba(200,160,255,${glow}), rgba(200,160,255,0))`, mixBlendMode: "screen" }} />
      <Img src={animFrame("crystal-ball", n)} style={{ position: "absolute", left: CB.x - CB.w / 2, top: CB.bottom - h + rise + sink, width: CB.w, height: h, filter: "drop-shadow(0 20px 24px rgba(0,0,0,.55))" }} />
    </>
  );
};

/** The footlights: the 20 credit bulbs ($1 free = 20 questions), all lit, never spent on screen. */
const Footlights: React.FC = () => (
  <>
    <div style={{ position: "absolute", left: 0, right: 0, top: 860, height: 220, background: "radial-gradient(ellipse 60% 100% at 50% 100%, rgba(255,190,100,.22), rgba(255,190,100,0))", mixBlendMode: "screen" }} />
    <div style={{ position: "absolute", left: (W - 1240) / 2, top: 1016, width: 1240 }}>
      <BulbMeter s={2.3} total={20} lit={20} width={1240} />
    </div>
  </>
);

export const F3RelitH: React.FC = () => {
  const frame = useCurrentFrame();
  const L = (layers as any).h;

  let seamX: number | undefined;
  if (frame >= T.seamIn[0] && frame < T.seamOut[1]) {
    if (frame < T.seamIn[1]) seamX = SEAM_X * ease((frame - T.seamIn[0]) / (T.seamIn[1] - T.seamIn[0]));
    else if (frame < T.seamOut[0]) seamX = SEAM_X;
    else seamX = SEAM_X * (1 - ease((frame - T.seamOut[0]) / (T.seamOut[1] - T.seamOut[0])));
  }

  // the plate's placement (cover, bottom-anchored), to aim The Lightkeeper's eyes at each window
  const k = Math.max(W / L.w, 1080 / L.h);
  const pw = L.w * k;
  const px = (W - pw) / 2;
  const lk = SUMMON[2];
  let gx = -0.75,
    gy = 0.6;
  if (frame < T.soulsOut) [gx, gy] = [-0.2, 0.2];
  TM.wins.forEach((w, i) => {
    if (frame >= w - 2) {
      const g = L.groups[i];
      gx = Math.max(-1, Math.min(1, (px + (g.x + g.w / 2) * pw - lk.cx) / 420));
      gy = 0.8;
    }
  });
  if (frame >= T.seamIn[0]) [gx, gy] = [-0.3, 0.35];
  if (frame >= T.rush) [gx, gy] = [-0.1, 0.1];

  const ck = curtainAmount(frame, T.curtain);
  const lkEnd = cut("soul-lightkeeper");
  const endW = 470;
  const endH = (endW * lkEnd.h) / lkEnd.w;

  return (
    <AbsoluteFill style={{ background: "#0a0610", overflow: "hidden" }}>
      <RelitPlate fmt="h" frame={frame} seamX={seamX} tm={TM} />
      <Curtain close={ck} fmt="h" />

      {seamX !== undefined && frame >= T.seamIn[1] - 2 && frame < T.seamOut[0] + 2 && (
        <>
          <Label x={SEAM_X - 340} y={820} text="Before." />
          <Label x={SEAM_X + 40} y={820} text="After." />
        </>
      )}

      {/* the hook: a question falls into the black sky */}
      <Hung at={-3} x={460} y={110} w={1000} h={200} seed="hook" dropFrom={200} swing={0.03} period={2} exitAt={T.qExit}>
        <FeltTag w={1000} tone="cream" s={1.3}>
          <TagText text="What’s wrong with this picture?" size={86} color={C.night} />
        </FeltTag>
      </Hung>

      {/* the summoning: the crystal ball, then three souls are lowered, as on the summon page */}
      <CrystalBall frame={frame} />
      <Surtitle at={T.ask} out={T.soulsOut + 4} text="Ask an expert’s soul." x={70} y={86} w={520} size={46} align="left" />
      {SUMMON.map((s) => {
        const a = cut(s.id);
        const h = (s.w * a.h) / a.w;
        const isLk = s.id === "soul-lightkeeper";
        if (frame >= (isLk ? T.lkExit : T.soulsOut) + 14) return null;
        return (
          <Hung key={s.id} at={s.at} x={s.cx - s.w / 2} y={s.y} w={s.w} h={h} seed={s.id} swing={0.035} period={2 + (s.at % 5) * 0.1} exitAt={isLk ? T.lkExit : T.soulsOut}>
            <Puppet name={s.id} x={s.w / 2} y={h} width={s.w} gx={isLk ? gx : 0} gy={isLk ? gy : 0.2} blinkSeed={s.id} />
            <div style={{ position: "absolute", left: -60, top: h - 16, width: s.w + 120, display: "flex", justifyContent: "center" }}>
              <SoulTag name={s.name} trade={s.trade} badge={BADGE} s={1.45} />
            </div>
          </Hung>
        );
      })}

      {/* the question, in the summon page's own box; the patch is never pressed */}
      <Hung at={T.askBox} x={70} y={80} w={900} h={260} threads={2} seed="ask" swing={0.015} period={2.3} exitAt={T.askOut}>
        <AskBox text={QUESTION} typeAt={-9999} s={1.55} width={900} />
      </Hung>

      {/* the answer, one line at a time */}
      {[T.strip1, T.strip2, T.strip3].map((at, i) => {
        const next = [T.strip2, T.strip3, T.seamIn[0]][i];
        return (
          <Hung key={i} at={at} x={70} y={80} w={900} h={i === 2 ? 220 : 170} threads={2} seed={"s" + i} swing={0.02} period={2.2} exitAt={next - 4}>
            <FeltTag w={900} tone="cream" s={1.05} pad={22} eyelet={false} style={{ textAlign: "left" }}>
              <div style={{ fontFamily: FONT_BODY, fontWeight: 800, fontSize: 44, lineHeight: 1.22, color: C.night }}>{LINES[i]}</div>
            </FeltTag>
          </Hung>
        );
      })}

      {/* the price, said as a price */}
      {frame >= T.price && frame < T.rush + 6 && (
        <>
          <Hung at={T.price} x={70} y={70} w={1000} h={150} threads={2} seed="p" swing={0.015} period={2.3} exitAt={T.rush - 4}>
            <FeltHead text="5¢ an answer." size={150} color={C.cream} accentFrom={1} accent={C.amber} align="left" />
          </Hung>
          {frame >= T.price + 8 && frame < T.rush - 4 && (
            <div style={{ position: "absolute", left: 80, top: 250, width: 1100, fontFamily: FONT_BODY, fontWeight: 800, fontSize: 36, color: C.cream, textShadow: "0 2px 8px rgba(0,0,0,.85)" }}>{CREDIT_LINE}</div>
          )}
        </>
      )}

      {/* the price half of the same answer */}
      <Hung at={T.rush} x={70} y={80} w={980} h={240} threads={2} seed="rush" swing={0.02} period={2.2} exitAt={T.judge - 4}>
        <FeltTag w={980} tone="amber" s={1.05} pad={22} eyelet={false} style={{ textAlign: "left" }}>
          <div style={{ fontFamily: FONT_BODY, fontWeight: 800, fontSize: 42, lineHeight: 1.24, color: "#3d2406" }}>{RUSH}</div>
        </FeltTag>
      </Hung>

      {/* the rule of thumb */}
      {frame >= T.judge && frame < T.curtain + 4 && (
        <>
          <Hung at={T.judge} x={70} y={84} w={1200} h={110} threads={2} seed="j1" swing={0.015} period={2.3} exitAt={T.curtain - 6}>
            <FeltHead text="Use web search for facts." size={104} color={C.cream} align="left" />
          </Hung>
          <Hung at={T.judge + 12} x={70} y={204} w={1200} h={110} threads={2} seed="j2" swing={0.02} period={2.1} exitAt={T.curtain - 6}>
            <FeltHead text="Use a soul for judgement." size={104} color={C.amber} align="left" />
          </Hung>
        </>
      )}

      {/* curtain call */}
      {frame >= T.curtain + 4 && (
        <>
          <Hung at={T.lkEnd} x={1390} y={250} w={endW} h={endH} seed="lk2" swing={0.03} period={2.2}>
            <Puppet name="soul-lightkeeper" x={endW / 2} y={endH} width={endW} gx={-0.35} gy={0.2} blinkSeed="lk2" />
          </Hung>
          <Hung at={T.e3} x={140} y={548} w={520} h={100} seed="e3" swing={0.03} period={1.8} hideThreads dropFrom={420}>
            <FeltTag w={520} tone="cream" s={1.15} pad={16}>
              <div style={{ fontFamily: FONT_MONO, fontWeight: 700, fontSize: 44, color: C.night }}>sellyoursoul.dev</div>
            </FeltTag>
          </Hung>
          <Hung at={T.e1} x={130} y={170} w={1100} h={150} threads={2} seed="e1" swing={0.015} period={2.3}>
            <FeltHead text="Search reads." size={156} color={C.cream} align="left" />
          </Hung>
          <Hung at={T.e2} x={130} y={340} w={1100} h={150} threads={2} seed="e2" swing={0.02} period={2.1}>
            <FeltHead text="Souls answer." size={156} color={C.amber} align="left" />
          </Hung>
          {frame >= T.small && (
            <div style={{ position: "absolute", left: 0, top: 944, width: W, textAlign: "center", fontFamily: FONT_BODY, fontWeight: 800, fontSize: 36, color: C.cream, textShadow: "0 2px 6px rgba(20,6,20,.85)" }}>
              The first $1 is on the house: 20 questions.
            </div>
          )}
        </>
      )}

      <Footlights />
      <Finish vignette={0.45} grain={0.12} />

      {/* sound (effects peak-normalized to -1 dBFS) */}
      <Sequence from={0} durationInFrames={T.humEnd} layout="none">
        <Audio src={staticFile("audio/hum.mp3")} volume={0.3} loop />
      </Sequence>
      <Sfx src="zip.mp3" at={0} volume={0.32} />
      <Sfx src="pizz.mp3" at={4} volume={0.45} rate={0.8} />
      <Sfx src="zip.mp3" at={T.ball} volume={0.26} rate={0.8} />
      <Sfx src="bell.mp3" at={60} volume={0.14} rate={1.4} />
      {SUMMON.map((s, i) => (
        <React.Fragment key={s.id}>
          <Sfx src="zip.mp3" at={s.at} volume={0.28} rate={1 + i * 0.06} />
          <Sfx src="pizz.mp3" at={s.at + 5} volume={0.42} rate={0.9 + i * 0.12} />
        </React.Fragment>
      ))}
      <Sfx src="zip.mp3" at={T.soulsOut} volume={0.26} rate={1.25} />
      <Sfx src="zip.mp3" at={T.askBox} volume={0.28} />
      <Sfx src="pizz.mp3" at={T.askBox + 5} volume={0.4} rate={1.05} />
      {[T.strip1, T.strip2, T.strip3].map((a, i) => (
        <React.Fragment key={"s" + i}>
          <Sfx src="zip.mp3" at={a} volume={0.26} rate={1.1} />
          <Sfx src="pizz.mp3" at={a + 5} volume={0.4} rate={1.12 + i * 0.12} />
        </React.Fragment>
      ))}
      <Sequence from={T.humEnd} durationInFrames={F3_H_FRAMES - T.humEnd} layout="none">
        <Audio src={staticFile("audio/dusk.mp3")} volume={(f) => Math.min(0.08, f / 60)} loop />
      </Sequence>
      <Music src="f3-30a.mp3" from={T.humEnd} volume={0.45} fadeOutAt={F3_H_FRAMES - 30} fadeOut={28} />
      {TM.wins.map((w, i) => (
        <Sfx key={"w" + i} src="switch.mp3" at={w} volume={0.5} rate={1 + i * 0.03} />
      ))}
      <Sfx src="threadpull.mp3" at={T.seamIn[0]} volume={0.38} />
      <Sfx src="threadpull.mp3" at={T.seamOut[0]} volume={0.32} rate={1.2} />
      <Sfx src="zip.mp3" at={T.price} volume={0.28} />
      <Sfx src="bell.mp3" at={T.price + 5} volume={0.32} />
      <Sfx src="zip.mp3" at={T.rush} volume={0.28} />
      <Sfx src="pizz.mp3" at={T.rush + 5} volume={0.4} rate={0.95} />
      <Sfx src="zip.mp3" at={T.judge} volume={0.28} />
      <Sfx src="pizz.mp3" at={T.judge + 5} volume={0.42} rate={1.0} />
      <Sfx src="pizz.mp3" at={T.judge + 17} volume={0.42} rate={1.12} />
      <Sfx src="curtain.mp3" at={T.curtain - 2} volume={0.4} />
      <Sfx src="zip.mp3" at={T.lkEnd} volume={0.26} />
      <Sfx src="pizz.mp3" at={T.e1 + 5} volume={0.48} rate={0.75} />
      <Sfx src="pizz.mp3" at={T.e2 + 5} volume={0.48} rate={1.12} />
      <Sfx src="pizz.mp3" at={T.e3 + 5} volume={0.52} rate={1.0} />
    </AbsoluteFill>
  );
};

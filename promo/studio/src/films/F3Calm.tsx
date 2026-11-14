import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Badge } from "../components/FeltUI";
import { Puppet } from "../components/Puppet";
import { cut } from "../lib/assets";
import { ensureFonts } from "../lib/fonts";
import { C, FONT_BODY, FONT_MONO } from "../lib/tokens";
import layers from "../../public/gen/relit-layers.json";
import { CREDIT_LINE, Label, RelitPlate, RelitTiming } from "./F3Relit";
import { Curtain, FeltHead, FeltTag, Finish, Hung, Sfx, TagText, curtainAmount } from "./kit";

ensureFonts();

// Film 3, v3 "Relit": the felt theatre, calmer. Hook: a wrong-looking felt house and the question
// "What's wrong with this picture?" Middle: The Lightkeeper's one quoted answer, held long while the
// set relights to dusk, then a before/after seam. End: curtain call as music option C fades (11.5 s).
// The answer is demo copy from the site, credited as a sample from a demo soul. 15 s, three lines.
export const F3CALM_V = 360;

const QUOTE = "“…set it 15 to 25 minutes after sunset, not at night. … three or four lit windows read as a home…”";

const T = {
  qExit: 48,
  lk: 26,
  strip: 54,
  stripOut: 190,
  seamIn: [196, 206] as const,
  seamOut: [236, 246] as const,
  lkExit: 262,
  curtain: 276,
  lkEnd: 282,
  e1: 290,
  e2: 302,
  e3: 314,
  small: 322,
};
const TM: RelitTiming = { sky: [70, 100], rest: [104, 130], wins: [140, 152, 164, 176], open: 99999 };

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export const F3CalmV: React.FC = () => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const lk = cut("soul-lightkeeper");
  const lkW = 400;
  const lkH = (lkW * lk.h) / lk.w;

  let seamX: number | undefined;
  if (frame >= T.seamIn[0] && frame < T.seamOut[1]) {
    if (frame < T.seamIn[1]) seamX = width * 0.5 * ease((frame - T.seamIn[0]) / (T.seamIn[1] - T.seamIn[0]));
    else if (frame < T.seamOut[0]) seamX = width * 0.5;
    else seamX = width * 0.5 * (1 - ease((frame - T.seamOut[0]) / (T.seamOut[1] - T.seamOut[0])));
  }

  // The Lightkeeper looks down at the house, then at each window as it lights
  let gx = -0.6,
    gy = 0.7;
  TM.wins.forEach((w, i) => {
    if (frame >= w - 2) {
      const g = (layers as any).v.groups[i];
      gx = Math.max(-1, Math.min(1, ((g.x + g.w / 2) * width - 840) / 300));
      gy = 0.85;
    }
  });
  if (frame >= T.seamIn[0]) [gx, gy] = [-0.2, 0.3];

  const ck = curtainAmount(frame, T.curtain);

  return (
    <AbsoluteFill style={{ background: "#0a0610", overflow: "hidden" }}>
      <RelitPlate fmt="v" frame={frame} seamX={seamX} origin={[0.5, 0.62]} tm={TM} />
      <Curtain close={ck} fmt="v" />

      {seamX !== undefined && frame >= T.seamIn[1] - 2 && frame < T.seamOut[0] + 2 && (
        <>
          <Label x={60} y={1330} text="Before." />
          <Label x={width / 2 + 40} y={1330} text="After." />
        </>
      )}

      {/* the hook: the question is already falling into the black sky on frame 1 */}
      <Hung at={-1} x={110} y={360} w={860} h={210} seed="hook" dropFrom={330} swing={0.03} period={2} exitAt={T.qExit}>
        <FeltTag w={860} tone="cream" s={1.25}>
          <TagText text="What’s wrong with this picture?" size={78} color={C.night} />
        </FeltTag>
      </Hung>

      {/* The Lightkeeper, lowered into the sky; its label carries its honest status and price */}
      {frame < T.lkExit + 14 && (
        <Hung at={T.lk} x={640} y={250} w={lkW} h={lkH} seed="lk" swing={0.03} period={2.2} exitAt={T.lkExit}>
          <Puppet name="soul-lightkeeper" x={lkW / 2} y={lkH} width={lkW} gx={gx} gy={gy} blinkSeed="lk" />
          <div style={{ position: "absolute", left: -60, top: lkH - 14, width: lkW + 120, display: "flex", justifyContent: "center" }}>
            <FeltTag w={420} tone="cream" s={1.05} pad={16} eyelet={false}>
              <TagText text="The Lightkeeper" size={50} color={C.night} />
              <div style={{ fontFamily: FONT_BODY, fontWeight: 800, fontSize: 24, color: C.mutedInk, marginTop: 2 }}>5¢ an answer</div>
              <div style={{ marginTop: 8 }}>
                <Badge kind="demo" s={1.25} />
              </div>
            </FeltTag>
          </div>
        </Hung>
      )}

      {/* the one line of the middle: the answer, quoted with its trims, held while the set relights */}
      <Hung at={T.strip} x={40} y={300} w={580} h={300} threads={2} seed="strip" swing={0.015} period={2.4} fall={7} exitAt={T.stripOut}>
        <FeltTag w={580} tone="cream" s={1.05} pad={22} eyelet={false} style={{ textAlign: "left" }}>
          <div style={{ fontFamily: FONT_BODY, fontWeight: 800, fontSize: 40, lineHeight: 1.25, color: C.night }}>{QUOTE}</div>
        </FeltTag>
      </Hung>
      {frame >= T.strip + 14 && frame < T.stripOut && (
        <div style={{ position: "absolute", left: 50, top: 680, width: 560, fontFamily: FONT_BODY, fontWeight: 800, fontSize: 28, lineHeight: 1.25, color: C.cream, textShadow: "0 2px 8px rgba(0,0,0,.85)" }}>{CREDIT_LINE}</div>
      )}

      {/* curtain call */}
      {frame >= T.curtain + 4 && (
        <>
          <Hung at={T.lkEnd} x={540 - 230} y={640} w={460} h={(460 * lk.h) / lk.w} seed="lk2" swing={0.025} period={2.3} fall={7}>
            <Puppet name="soul-lightkeeper" x={230} y={(460 * lk.h) / lk.w} width={460} gx={0} gy={0.25} blinkSeed="lk2" />
          </Hung>
          <Hung at={T.e1} x={40} y={272} w={1000} h={140} threads={2} seed="e1" swing={0.012} period={2.4} fall={7}>
            <FeltHead text="Search reads." size={140} color={C.cream} />
          </Hung>
          <Hung at={T.e2} x={40} y={420} w={1000} h={140} threads={2} seed="e2" swing={0.015} period={2.2} fall={7}>
            <FeltHead text="Souls answer." size={140} color={C.amber} />
          </Hung>
          <Hung at={T.e3} x={300} y={1282} w={480} h={100} seed="e3" swing={0.02} period={2} hideThreads dropFrom={420} fall={7}>
            <FeltTag w={480} tone="cream" s={1.1} pad={16}>
              <div style={{ fontFamily: FONT_MONO, fontWeight: 700, fontSize: 40, color: C.night }}>sellyoursoul.dev</div>
            </FeltTag>
          </Hung>
          {frame >= T.small && (
            <div style={{ position: "absolute", left: 40, top: 1394, width: 1000, textAlign: "center", fontFamily: FONT_BODY, fontWeight: 800, fontSize: 33, color: C.cream, textShadow: "0 2px 6px rgba(20,6,20,.8)" }}>
              The first $1 is on the house: 20 questions.
            </div>
          )}
        </>
      )}

      <Finish vignette={0.5} grain={0.12} />

      {/* sound: music option C, the mains hum until the sky lifts, one switch per window, the curtain */}
      <Sequence from={0} durationInFrames={F3CALM_V} layout="none">
        <Audio src={staticFile("v3/menu/C.mp3")} volume={0.72} />
      </Sequence>
      <Sequence from={0} durationInFrames={TM.sky[0]} layout="none">
        <Audio src={staticFile("audio/hum.mp3")} volume={(f) => 0.22 * Math.min(1, (TM.sky[0] - f) / 6)} />
      </Sequence>
      {TM.wins.map((w, i) => (
        <Sfx key={w} src="switch.mp3" at={w} volume={0.38} rate={1 + i * 0.03} dur={12} />
      ))}
      <Sfx src="curtain.mp3" at={T.curtain - 2} volume={0.38} />
    </AbsoluteFill>
  );
};

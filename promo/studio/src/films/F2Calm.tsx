import React from "react";
import { AbsoluteFill, Audio, Img, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { animFrame, cut } from "../lib/assets";
import { ensureFonts } from "../lib/fonts";
import { C, FONT_BODY, FONT_MONO } from "../lib/tokens";
import { PAGE, PageContent } from "./F2Skeletons";
import { Backdrop, Curtain, FeltHead, FeltTag, Finish, Hung, Sfx, Surtitle, curtainAmount } from "./kit";

ensureFonts();

// Film 2, v3 "Skeletons": the felt theatre, calmer. Hook: the wardrobe door snaps open and the
// skeleton shushes under "Your notes have skeletons." Middle: one page, its secrets unpicked and
// patched, held long under one line. End: curtain call as music option B ends. 15 s, three lines.
export const F2CALM_V = 360;
const FLOOR_Y = 1440;

const T = {
  hlExit: 46,
  pageDrop: 44,
  macro: 62, // the unpick (the 9:16 v1 macro, re-timed: its frame 42 plays here)
  line: 98,
  caption: 140,
  lineOut: 222,
  back: 230, // back to the wardrobe
  curtain: 236,
  e1: 248,
  e2: 260,
  e3: 272,
  small: 282,
};
const pageF = (f: number) => (f < T.macro ? 42 : Math.min(126, 42 + (f - T.macro)));

const WARD = { x: 540, bottom: 1578, w: 760 };
const WARD_H = (WARD.w * 1044) / 799;
function wardrobeFrame(frame: number): { clip: "skeleton-closet" | "skeleton-closet-exit"; n: number } {
  if (frame < 8) return { clip: "skeleton-closet", n: 9 + frame }; // the door snaps open, on ones
  if (frame < 12) return { clip: "skeleton-closet", n: frame < 10 ? 17 : 19 };
  if (frame < 20) return { clip: "skeleton-closet", n: 33 + (frame - 12) }; // "shh"
  if (frame < T.curtain + 4) return { clip: "skeleton-closet", n: Math.min(48, 41 + Math.floor((frame - 20) / 2)) };
  return { clip: "skeleton-closet-exit", n: Math.min(48, 9 + Math.floor((frame - (T.curtain + 4)) / 2)) }; // wave, shut the door
}
const Wardrobe: React.FC<{ frame: number; blur?: number; scale?: number; dx?: number; dy?: number }> = ({ frame, blur = 0, scale = 1, dx = 0, dy = 0 }) => {
  const { clip, n } = wardrobeFrame(frame);
  const w = WARD.w * scale;
  const h = WARD_H * scale;
  const top = WARD.bottom + dy - h;
  return (
    <>
      <div style={{ position: "absolute", left: WARD.x + dx - w * 0.4, top: top + h * 0.952 - h * 0.028, width: w * 0.8, height: h * 0.06, borderRadius: "50%", background: "radial-gradient(closest-side, rgba(60,32,30,.5), rgba(60,32,30,0))", filter: `blur(${5 + blur}px)` }} />
      <Img src={animFrame(clip, n)} style={{ position: "absolute", left: WARD.x - w / 2 + dx, top, width: w, height: h, filter: blur ? `blur(${blur}px)` : undefined }} />
    </>
  );
};

export const F2CalmV: React.FC = () => {
  const frame = useCurrentFrame();
  const macro = frame >= T.macro && frame < T.back;
  const ck = curtainAmount(frame, T.curtain);
  const dimK = interpolate(frame, [T.curtain, T.curtain + 10], [0, 0.86], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const page = cut("prop-blank-page");
  const ph = (PAGE.w * page.h) / page.w;
  const push = macro ? (frame - T.macro) / (T.back - T.macro) : 0;
  return (
    <AbsoluteFill style={{ background: C.cream, overflow: "hidden" }}>
      <Backdrop tone="cream" floorY={FLOOR_Y} glow={{ x: 0.3, y: 0.35 }} />
      {dimK > 0 && <AbsoluteFill style={{ background: `rgba(28,17,41,${dimK})` }} />}
      {ck > 0 && (
        <div style={{ position: "absolute", left: 0, top: 0, width: 1080, height: FLOOR_Y, overflow: "hidden" }}>
          <Curtain close={ck} fmt="v" />
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 70, background: "linear-gradient(rgba(20,8,20,0), rgba(20,8,20,.6))" }} />
        </div>
      )}
      {dimK > 0 && <div style={{ position: "absolute", left: -20, top: 1380, width: 1120, height: 320, borderRadius: "50%", background: `radial-gradient(closest-side, rgba(255,214,150,${0.45 * dimK}), rgba(255,214,150,0))`, mixBlendMode: "screen" }} />}

      {!macro && <Wardrobe frame={frame} />}

      {/* the notes drop in front of the wardrobe */}
      {frame < T.macro && (
        <Hung at={T.pageDrop} x={150} y={1000} w={400} h={(400 * page.h) / page.w} seed="page" swing={0.03} period={1.8}>
          <div style={{ width: PAGE.w, height: ph, transform: `scale(${400 / PAGE.w})`, transformOrigin: "0 0", position: "relative", filter: "drop-shadow(0 30px 30px rgba(80,50,40,.35))" }}>
            <PageContent frame={0} />
          </div>
        </Hung>
      )}

      {/* the unpick, close up, the skeleton soft behind */}
      {macro && (
        <>
          <Wardrobe frame={frame} blur={14} scale={1.9 * (1 + 0.012 * push)} dx={165} dy={374} />
          <AbsoluteFill style={{ transform: `scale(${1 + 0.03 * push})`, transformOrigin: "500px 900px" }}>
            <div style={{ position: "absolute", left: PAGE.left, top: PAGE.top + 80, width: PAGE.w, height: ph, transform: "rotate(-1.5deg)", filter: "drop-shadow(0 30px 40px rgba(80,50,40,.35))" }}>
              <PageContent frame={pageF(frame)} tools />
            </div>
          </AbsoluteFill>
        </>
      )}

      {/* the hook: the headline is already hanging on frame 1 */}
      {frame < T.hlExit + 12 && (
        <Hung at={-14} x={40} y={236} w={1000} h={150} threads={2} seed="hl" swing={0.02} period={2.2} exitAt={T.hlExit} threadColor="rgba(91,74,110,.55)">
          <FeltHead text="Your notes have skeletons." size={112} color={C.night} accentFrom={3} accent={C.coral} />
        </Hung>
      )}

      {/* the one line of the middle, held long, and its small print */}
      <Surtitle at={T.line} out={T.lineOut} text="Sell your know-how. Not your clients." x={20} y={240} w={1040} size={46} />
      <Surtitle at={T.caption} out={T.lineOut} text="Done by your own agent, on your machine." x={40} y={340} w={1000} size={38} tone="cream" />

      {/* curtain call */}
      {frame >= T.curtain + 6 && (
        <>
          <Hung at={T.e1} x={40} y={226} w={1000} h={134} threads={2} seed="e1" swing={0.012} period={2.4} fall={7}>
            <FeltHead text="Sell your soul." size={132} color={C.cream} />
          </Hung>
          <Hung at={T.e2} x={40} y={360} w={1000} h={122} threads={2} seed="e2" swing={0.015} period={2.2} fall={7}>
            <FeltHead text="Keep your secrets." size={120} color={C.amber} />
          </Hung>
          <Hung at={T.e3} x={300} y={496} w={480} h={96} seed="e3" swing={0.02} period={2} hideThreads dropFrom={500} fall={7}>
            <FeltTag w={480} tone="cream" s={1.1} pad={16}>
              <div style={{ fontFamily: FONT_MONO, fontWeight: 700, fontSize: 40, color: C.night }}>sellyoursoul.dev</div>
            </FeltTag>
          </Hung>
          {frame >= T.small && (
            <div style={{ position: "absolute", left: 40, top: 1394, width: 1000, textAlign: "center", fontFamily: FONT_BODY, fontWeight: 800, fontSize: 33, color: C.cream, textShadow: "0 2px 6px rgba(20,6,20,.85), 0 0 18px rgba(20,6,20,.6)" }}>
              Read the prompt before you paste it.
            </div>
          )}
        </>
      )}

      <Finish tone={dimK > 0.4 ? "night" : "cream"} vignette={0.32 + 0.25 * dimK} grain={0.12} />

      {/* sound: music option B, plus the door, the shush, the seam ripper and the curtain */}
      <Sequence from={0} durationInFrames={F2CALM_V} layout="none">
        <Audio src={staticFile("v3/menu/B.mp3")} volume={0.72} />
      </Sequence>
      <Sfx src="creak.mp3" at={0} trim={20} volume={0.4} dur={40} />
      <Sfx src="shh.mp3" at={10} volume={0.45} dur={30} />
      {[68, 74, 80].map((s) => (
        <Sfx key={s} src="seamripper.mp3" at={s - 10} volume={0.4} dur={16} />
      ))}
      <Sfx src="curtain.mp3" at={T.curtain - 2} volume={0.38} />
    </AbsoluteFill>
  );
};

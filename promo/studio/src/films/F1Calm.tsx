import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Puppet } from "../components/Puppet";
import { cut } from "../lib/assets";
import { ensureFonts } from "../lib/fonts";
import { C, FONT_BODY, FONT_MONO } from "../lib/tokens";
import { AnswerNote, PriceTag } from "./F1QuickQuestion";
import { Backdrop, Curtain, FeltHead, FeltTag, Finish, Hung, Sfx, Surtitle, TagText, curtainAmount } from "./kit";

ensureFonts();

// Film 1, v3: the felt theatre again. A fast hook (four free questions bonk the ghost inside
// a second), then a calm middle with one line held long, then the ghost dozes and the curtain
// closes where music option C begins to fade (11.5 s). 15 s at 24 fps; three lines in all.
export const F1CALM_V = 360;

const GX = 540;
const G_BOTTOM = 1262;
const G_W = 700;

const T = {
  hits: [3, 12, 18, 24], // each question lands (the first on the head)
  blink: 50,
  price: 66, // the price tag falls; lands on 71
  freeze: 72,
  line: 84,
  lineOut: 196,
  answers: [204, 212, 220, 228],
  doze: [212, 250] as const,
  curtain: 276,
  e1: 286,
  e2: 298,
  e3: 310,
  small: 318,
};

const easeOut = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);

type Q = { text: string; x: number; y: number; w: number; h: number; size: number };
const FIRST = { text: "Quick question?", w: 544, h: 168, size: 78 };
const PILE: Q[] = [
  { text: "Can I pick your brain?", x: 40, y: 250, w: 470, h: 214, size: 68 },
  { text: "Just one thing?", x: 596, y: 238, w: 452, h: 168, size: 70 },
  { text: "Free advice?", x: 640, y: 690, w: 400, h: 150, size: 68 },
];

/** Squash on every hit, sink under the pile, spring back up when the price arrives. */
function ghostState(frame: number) {
  let squash = 0;
  let sink = 0;
  for (const h of T.hits) {
    const l = frame - h;
    if (l >= 0) {
      squash += 0.11 * Math.exp(-l / 3.4) * (l < 12 ? 1 : 0.3);
      sink += 20 * easeOut(l / 4);
    }
  }
  if (frame >= T.price) sink *= 1 - easeOut((frame - T.price) / 18);
  return { squash, sink };
}

export const F1CalmV: React.FC = () => {
  const frame = useCurrentFrame();
  const g = cut("plain-ghost");
  const gH = (G_W * g.h) / g.w;
  const { squash, sink } = ghostState(frame);
  const gBottom = G_BOTTOM + sink;
  const headTopRest = G_BOTTOM - gH + gH * 0.03;
  const headTop = gBottom - gH * (1 - squash) + gH * 0.03 * (1 - squash);
  const firstY = headTopRest - FIRST.h + 14;

  let gx = 0,
    gy = -0.85;
  if (frame >= T.hits[3] + 8) [gx, gy] = [0, 0.15]; // deadpan, at you
  if (frame >= T.price + 6) [gx, gy] = [0.8, 0.35]; // at the price
  if (frame >= T.answers[0]) [gx, gy] = [0, 0.2];

  let blink: number | undefined;
  let squint: number | undefined;
  for (const h of T.hits) if (frame >= h && frame < h + 7) squint = 1;
  if (frame >= T.blink && frame < T.blink + 6) blink = frame < T.blink + 2 ? 0.6 : frame < T.blink + 4 ? 1 : 0.4;
  if (frame >= 120 && frame < 126) blink = frame < 122 ? 0.6 : frame < 124 ? 1 : 0.4;
  if (frame >= T.doze[0]) blink = Math.min(0.94, (frame - T.doze[0]) / (T.doze[1] - T.doze[0]));

  const ck = curtainAmount(frame, T.curtain);
  const end = frame >= T.curtain + 6;

  return (
    <AbsoluteFill style={{ background: C.nightDeep, overflow: "hidden" }}>
      <Backdrop tone="night" spot={{ x: GX, w: 1040, h: 1580, opacity: 0.18 }} pool={{ x: GX, y: 1470, rx: 380, ry: 62, opacity: 0.32 }} floorY={1460} glow={{ x: 0.5, y: 0.44 }} />
      <Curtain close={ck} fmt="v" />

      {end && (
        <Hung at={T.e3} x={300} y={1282} w={480} h={100} seed="e3" swing={0.02} period={2.2} hideThreads dropFrom={420} fall={7}>
          <FeltTag w={480} tone="cream" s={1.1} pad={16}>
            <div style={{ fontFamily: FONT_MONO, fontWeight: 700, fontSize: 40, color: C.night }}>sellyoursoul.dev</div>
          </FeltTag>
        </Hung>
      )}

      <div style={{ position: "absolute", left: GX - 240, top: 1448, width: 480, height: 46, borderRadius: "50%", background: "radial-gradient(closest-side, rgba(8,3,14,.62), rgba(8,3,14,0))", filter: "blur(3px)" }} />
      <Puppet
        name="plain-ghost"
        x={GX}
        y={gBottom}
        width={G_W}
        gx={gx}
        gy={gy}
        blink={blink}
        squint={squint}
        blinkSeed="you"
        float={frame >= T.price ? 6 : 0}
        scaleX={1 + squash * 0.7}
        scaleY={1 - squash}
        origin={[0.5, 1]}
        breathe={0.008}
      />

      {/* the price */}
      <Hung at={T.price} x={594} y={1000} w={452} h={176} seed="price" swing={0.025} period={2.3} dropFrom={300} exitAt={T.curtain - 8}>
        <PriceTag frame={frame} snipFlip={99999} snipAt={99999} />
      </Hung>

      {/* the pile: three more free questions, inside a second */}
      {PILE.map((q, i) => (
        <Hung key={i} at={T.hits[i + 1] - 5} x={q.x} y={q.y} w={q.w} h={q.h} seed={"p" + i} swing={0.045} period={1.6 + i * 0.15} freezeAt={T.freeze} unfreezeAt={T.answers[0] - 6} exitAt={T.answers[i + 1] + 10}>
          <FeltTag w={q.w} tone="cream" s={1.15}>
            <TagText text={q.text} size={q.size} color={C.night} />
          </FeltTag>
          {frame >= T.answers[i + 1] && <AnswerNote at={T.answers[i + 1]} x={q.w - 170} y={q.h - 58} seed={i} />}
        </Hung>
      ))}

      {/* the first question is already falling on frame 1 and bonks the head on frame 3 */}
      <Hung
        at={-2}
        x={GX - FIRST.w / 2}
        y={firstY}
        w={FIRST.w}
        h={FIRST.h}
        seed="q0"
        swing={0.04}
        period={1.6}
        dropFrom={300}
        bounce
        freezeAt={T.freeze}
        unfreezeAt={T.answers[0] - 6}
        exitAt={T.answers[0] + 10}
        yOffset={frame < T.price + 18 ? headTop - headTopRest : 0}
      >
        <FeltTag w={FIRST.w} tone="cream" s={1.15}>
          <TagText text={FIRST.text} size={FIRST.size} color={C.night} />
        </FeltTag>
        {frame >= T.answers[0] && <AnswerNote at={T.answers[0]} x={FIRST.w - 170} y={FIRST.h - 58} seed={3} />}
      </Hung>

      {/* the one line of the middle, held long */}
      <Surtitle at={T.line} out={T.lineOut} text="Now AI agents pay for your know-how." x={30} y={1300} w={1020} size={50} />

      {/* curtain call */}
      {end && (
        <>
          <Hung at={T.e1} x={40} y={272} w={1000} h={140} threads={2} seed="e1" swing={0.012} period={2.4} fall={7}>
            <FeltHead text="Sell your soul." size={140} color={C.cream} />
          </Hung>
          <Hung at={T.e2} x={40} y={424} w={1000} h={124} threads={2} seed="e2" swing={0.015} period={2.2} fall={7}>
            <FeltHead text="Get paid for what you know." size={120} color={C.amber} />
          </Hung>
          {frame >= T.small && (
            <div style={{ position: "absolute", left: 40, top: 1394, width: 1000, textAlign: "center", fontFamily: FONT_BODY, fontWeight: 800, fontSize: 33, color: C.cream, opacity: easeOut((frame - T.small) / 10), textShadow: "0 2px 6px rgba(20,6,20,.8)" }}>
              One afternoon to set up. Payouts are not live yet.
            </div>
          )}
        </>
      )}

      <Finish />

      {/* sound: music option C, and only three effects (felt thump, shop bell, curtain) */}
      <Sequence from={0} durationInFrames={F1CALM_V} layout="none">
        <Audio src={staticFile("v3/menu/C.mp3")} volume={0.72} />
      </Sequence>
      {T.hits.map((h, i) => (
        <Sfx key={h} src="stamp.mp3" at={h} volume={i === 0 ? 0.6 : 0.42} rate={0.85 + i * 0.06} dur={12} />
      ))}
      <Sfx src="bell.mp3" at={T.freeze} volume={0.42} />
      <Sfx src="curtain.mp3" at={T.curtain - 2} volume={0.4} />
    </AbsoluteFill>
  );
};

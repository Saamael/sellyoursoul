import React from "react";
import { AbsoluteFill, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Puppet } from "../components/Puppet";
import { SOULS, cut } from "../lib/assets";
import { ensureFonts } from "../lib/fonts";
import { pendulum } from "../lib/physics";
import { C, FONT_BODY, FONT_DISPLAY, FONT_MONO } from "../lib/tokens";
import { AnswerNote, HousePiece, PriceTag, SOUL_FLIP, Scissors, SoulFlash, ghostState } from "./F1QuickQuestion";
import { Backdrop, Curtain, FeltHead, FeltTag, Finish, Hung, Music, Sfx, Stamp, Surtitle, TagText, curtainAmount } from "./kit";

ensureFonts();

// Film 1, "Quick question?", 16:9 cut: 30 s at 24 fps. The same gag staged wide, plus four beats:
// the drawers, "nobody types live", the casting call (every soul on the rail is a demo soul today),
// and the sum on a slate with its qualifiers in the same frame.
export const F1_H_FRAMES = 720;
const W = 1920;
const GX = 620;
const G_BOTTOM = 940;
const G_W = 520;

const T = {
  price: 42,
  freeze: 47,
  answers: [86, 98, 110, 122, 134],
  priceExit: 160,
  cab: 168,
  rattle: [186, 200],
  cabExit: 244,
  model: 252,
  auto: [258, 270, 282],
  flip: 300,
  rail: 330,
  wanted: 414,
  railEnd: 456,
  price2: 458,
  snipFlip: 470,
  snipAt: 482,
  priceExit2: 520,
  slate: 528,
  slateExit: 584,
  wifi: 590,
  shrug: 606,
  stamp: 614,
  curtain: 648,
  e1: 660,
  e2: 672,
  e3: 684,
  small: 694,
};
const HEAD_HITS = [3, 18, 24, 30, 36];

type Q = { text: string; at: number; x: number; y: number; w: number; h: number; font: "display" | "mono"; size: number; onHead?: boolean };
const QUESTIONS: Q[] = [
  { text: "Quick question?", at: -1, x: GX - 240, y: 0, w: 480, h: 150, font: "display", size: 80, onHead: true },
  { text: "Can I pick your brain?", at: 14, x: 40, y: 170, w: 620, h: 150, font: "display", size: 72 },
  { text: "Just one thing?", at: 20, x: 1080, y: 250, w: 470, h: 150, font: "display", size: 74 },
  { text: 'ask_soul: "Rush fee?"', at: 26, x: 700, y: 70, w: 600, h: 116, font: "mono", size: 38 },
  { text: "Free advice?", at: 32, x: 1380, y: 90, w: 420, h: 150, font: "display", size: 72 },
];
const AUTO = ["Quick one?", "Got a sec?", "One more?"];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// ------------------------------------------------------------- props drawn in felt

const Cabinet: React.FC<{ frame: number }> = ({ frame }) => {
  const labels = ["~/.claude/projects", "~/.codex/sessions"];
  return (
    <div style={{ position: "relative", width: 540, height: 470 }}>
      <div style={{ position: "absolute", inset: 0, borderRadius: "26px 30px 18px 22px", background: "linear-gradient(#6d2d57, #4a1d3b)", boxShadow: "0 10px 0 #33122a, 0 30px 50px rgba(8,3,16,.55)" }} />
      <div style={{ position: "absolute", inset: 0, borderRadius: "26px 30px 18px 22px", backgroundImage: `url(${staticFile("tex/felt-0.png")})`, backgroundSize: "900px", mixBlendMode: "soft-light", opacity: 0.85 }} />
      <div style={{ position: "absolute", inset: 12, borderRadius: "18px 22px 12px 16px", border: "3px dashed rgba(246,181,68,.35)" }} />
      {labels.map((label, i) => {
        const a = T.rattle[i];
        const shaking = frame >= a && frame < a + 8;
        const r = shaking ? (frame % 2 ? 5 : -5) : 0;
        const open = frame >= a + 8 ? Math.min(1, (frame - a - 8) / 3) * 26 : 0;
        return (
          <div key={i} style={{ position: "absolute", left: 40 + r, top: 46 + i * 206 + open * 0.15, width: 460, height: 176, transform: `scale(${1 + open / 400})` }}>
            {open > 0 && <div style={{ position: "absolute", left: 10, right: 10, top: -18, height: 40, borderRadius: "50%", background: "radial-gradient(closest-side, rgba(255,214,140,.7), rgba(255,214,140,0))", mixBlendMode: "screen" }} />}
            <div style={{ position: "absolute", inset: 0, borderRadius: "16px 20px 12px 14px", background: "linear-gradient(#8c3f6e, #6d2d57)", boxShadow: "0 7px 0 #3d1530, inset 0 2px 0 rgba(255,220,240,.15)" }} />
            <div style={{ position: "absolute", inset: 0, borderRadius: "16px 20px 12px 14px", backgroundImage: `url(${staticFile("tex/felt-1.png")})`, backgroundSize: "800px", mixBlendMode: "soft-light", opacity: 0.8 }} />
            <div style={{ position: "absolute", inset: 9, borderRadius: "11px 15px 8px 10px", border: "2.5px dashed rgba(251,241,225,.3)" }} />
            <div style={{ position: "absolute", left: 40, right: 40, top: 26, height: 70, borderRadius: "10px 13px 9px 12px", background: C.cream, boxShadow: "0 4px 0 #cdb38c", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONT_MONO, fontWeight: 700, fontSize: 32, color: C.night }}>
              {label}
            </div>
            <div style={{ position: "absolute", left: 180, top: 118, width: 100, height: 32, borderRadius: 16, background: `linear-gradient(#e2bf7a, ${C.brass})`, boxShadow: "0 4px 0 #8a6a2c, inset 0 2px 0 rgba(255,250,220,.6)" }} />
          </div>
        );
      })}
    </div>
  );
};

const ChalkText: React.FC<{ size: number; children: React.ReactNode }> = ({ size, children }) => (
  <div
    style={{
      position: "relative",
      fontFamily: FONT_DISPLAY,
      fontSize: size,
      lineHeight: 1.02,
      backgroundImage: `url(${staticFile("tex/felt-1.png")}), linear-gradient(#f6f1e4, #f6f1e4)`,
      backgroundBlendMode: "multiply",
      backgroundSize: `${size * 5}px, 100%`,
      WebkitBackgroundClip: "text",
      backgroundClip: "text",
      color: "transparent",
    }}
  >
    {children}
  </div>
);

/** The sum, chalked: still, with its qualifiers in the same frame. */
const Slate: React.FC = () => (
  <div style={{ position: "relative", width: 840, boxSizing: "border-box", padding: "40px 52px 36px", borderRadius: "20px 26px 18px 24px", background: "#2f2c36", boxShadow: "0 0 0 14px #8a5a2b, 0 0 0 18px #5b3a1b, 0 26px 50px rgba(8,3,16,.6)" }}>
    <div style={{ position: "absolute", inset: 0, borderRadius: "inherit", backgroundImage: `url(${staticFile("tex/felt-0.png")})`, backgroundSize: "900px", mixBlendMode: "soft-light", opacity: 0.9 }} />
    <div style={{ position: "absolute", inset: 0, borderRadius: "inherit", background: "radial-gradient(ellipse 60% 40% at 30% 35%, rgba(255,255,255,.08), rgba(255,255,255,0))" }} />
    <ChalkText size={104}>1,000 paid answers</ChalkText>
    <ChalkText size={104}>= $35 to you.</ChalkText>
    <div style={{ position: "relative", fontFamily: FONT_BODY, fontWeight: 800, fontSize: 33, color: "rgba(244,238,224,.9)", marginTop: 18 }}>A sum, not a forecast. Payouts are not live yet.</div>
  </div>
);

// ------------------------------------------------------------- the casting call

const RAIL = { y: 170, S: 300, X0: 1260, v: 50, len: 72 };
const railX = (frame: number) => {
  const l = clamp(frame - T.rail, 0, RAIL.len);
  const lin = RAIL.len - 12;
  const d = l <= lin ? RAIL.v * l : RAIL.v * lin + RAIL.v * ((l - lin) - ((l - lin) * (l - lin)) / 24);
  return RAIL.X0 - d;
};

const RailScene: React.FC<{ frame: number }> = ({ frame }) => {
  const { fps } = useVideoConfig();
  const off = railX(frame);
  const n = SOULS.length;
  return (
    <div style={{ position: "absolute", left: off, top: 0, width: 0, height: 0 }}>
      {/* the brass rail */}
      <div style={{ position: "absolute", left: -500, top: RAIL.y - 9, width: (n + 1) * RAIL.S + 1000, height: 18, borderRadius: 9, background: `linear-gradient(#f0d595, ${C.brass} 55%, #8a6a2c)`, boxShadow: "0 6px 10px rgba(8,3,16,.5)" }} />
      {SOULS.map((s, i) => {
        const x = i * RAIL.S;
        const sx = off + x;
        if (sx < -400 || sx > W + 400) return null;
        const a = cut(s.id);
        const w = 250;
        const h = (w * a.h) / a.w;
        const th = pendulum({ frames: 720, fps, period: 1.7 + (i % 3) * 0.17, damping: 0.04, theta0: 0.05 * (i % 2 ? 1 : -1), wind: 0.012, seed: "rail" + i });
        const deg = (-th[Math.min(719, frame - (frame % 2))] * 180) / Math.PI;
        const stampAt = T.rail + 6 + 6 * i;
        return (
          <div key={s.id} style={{ position: "absolute", left: x, top: RAIL.y, width: 0, height: 0, transform: `rotate(${deg}deg)`, transformOrigin: "0 0" }}>
            <div style={{ position: "absolute", left: -13, top: -13, width: 26, height: 26, borderRadius: "50%", border: `6px solid ${C.brass}`, boxSizing: "border-box" }} />
            <div style={{ position: "absolute", left: -1.5, top: 8, width: 3, height: 50, background: "rgba(239,227,204,.85)" }} />
            <div style={{ position: "absolute", left: -w / 2, top: 56, width: w, height: h }}>
              <Puppet name={s.id as any} x={w / 2} y={h} width={w} gx={0} gy={0.15} blinkSeed={s.id} />
            </div>
            <div style={{ position: "absolute", left: -125, top: 56 + h - 12, width: 250 }}>
              <FeltTag w={250} tone="cream" s={0.9} pad={14}>
                <TagText text={s.name} size={s.name.length > 14 ? 34 : 40} color={C.night} />
                <div style={{ height: 50 }} />
              </FeltTag>
              <div style={{ position: "absolute", left: 0, right: 0, top: 70, display: "flex", justifyContent: "center" }}>
                <Stamp at={stampAt} text="Demo soul" size={30} rot={i % 2 ? 7 : -8} color={C.berry} />
              </div>
            </div>
          </div>
        );
      })}
      {/* the empty hook at the end of the rail */}
      <div style={{ position: "absolute", left: n * RAIL.S, top: RAIL.y, width: 0, height: 0 }}>
        <div style={{ position: "absolute", left: -13, top: -13, width: 26, height: 26, borderRadius: "50%", border: `6px solid ${C.brass}`, boxSizing: "border-box" }} />
        <div style={{ position: "absolute", left: -1.5, top: 8, width: 3, height: 70, background: "rgba(239,227,204,.85)" }} />
        <div style={{ position: "absolute", left: -170, top: 74, width: 340 }}>
          <FeltTag w={340} tone="amber" s={1.1} pad={20}>
            <TagText text="Your soul here." size={58} color="#3d2406" />
          </FeltTag>
        </div>
      </div>
    </div>
  );
};

// ------------------------------------------------------------- the film

export const F1QuickQuestionH: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const gAsset = cut("plain-ghost");
  const gH = (G_W * gAsset.h) / gAsset.w;
  const { sink, scaleX, scaleY } = ghostState(frame, fps, 99999);
  const gBottom = G_BOTTOM + sink;
  const headTopRest = G_BOTTOM - gH + gH * 0.03;
  const headTop = gBottom - gH * scaleY + gH * 0.03 * scaleY;
  const railShot = frame >= T.rail && frame < T.railEnd;

  let gx = 0,
    gy = -0.85;
  if (frame >= T.freeze + 6) [gx, gy] = [0, 0.15];
  if (frame >= T.answers[0] - 2 && frame < T.cab) {
    const idx = Math.min(T.answers.length - 1, Math.max(0, Math.floor((frame - T.answers[0] + 2) / 12)));
    const q = QUESTIONS[idx];
    gx = clamp((q.x + q.w / 2 - GX) / 520, -1, 1);
    gy = -0.8;
  }
  if (frame >= T.cab + 4) [gx, gy] = [0.9, -0.2];
  if (frame >= T.model) [gx, gy] = [0.25, 0.5];
  if (frame >= T.flip) [gx, gy] = [0.1, 0.15];
  if (frame >= T.price2) [gx, gy] = [0.85, 0.3];
  if (frame >= T.slate + 4) [gx, gy] = [0.9, -0.3];
  if (frame >= T.wifi + 4) [gx, gy] = [0.85, -0.55];
  if (frame >= T.shrug + 2) [gx, gy] = [0.05, 0.25];
  if (frame >= T.curtain + 8) [gx, gy] = [0.3, 0.15];

  let blink: number | undefined;
  let squint: number | undefined;
  for (const h of HEAD_HITS) if (frame >= h && frame < h + 7) squint = 1;
  if (frame >= 62 && frame < 68) blink = frame < 64 ? 0.6 : frame < 66 ? 1 : 0.45;
  if (frame >= T.model + 2 && frame < T.flip - 2) blink = 0.62 + 0.08 * Math.sin((frame - T.model) / 5); // dozing while the soul answers
  if (frame >= 690) blink = Math.min(0.94, (frame - 690) / 16); // sleep on the job

  const shrug = frame >= T.shrug && frame < T.shrug + 24;
  const flipIdx = frame >= T.flip && frame < T.flip + SOUL_FLIP.length * 3 ? Math.floor((frame - T.flip) / 3) : -1;
  const ck = curtainAmount(frame, T.curtain);
  const showEnd = frame >= T.curtain + 8;

  return (
    <AbsoluteFill style={{ background: C.nightDeep, overflow: "hidden" }}>
      {railShot ? (
        <Backdrop tone="night" floorY={980} glow={{ x: 0.5, y: 0.25 }} />
      ) : (
        <Backdrop tone="night" spot={{ x: GX, w: 980, h: 1060, opacity: 0.18 }} pool={{ x: GX, y: 968, rx: 360, ry: 50, opacity: 0.32 }} floorY={960} glow={{ x: 0.33, y: 0.45 }} />
      )}
      <Curtain close={ck} fmt="h" />

      {railShot && (
        <>
          <RailScene frame={frame} />
          <Hung at={T.wanted} x={110} y={706} w={1200} h={150} threads={2} seed="wanted" swing={0.015} period={2.3}>
            <FeltHead text="Wanted: real souls." size={150} color={C.cream} accentFrom={1} accent={C.amber} align="left" />
          </Hung>
        </>
      )}

      {!railShot && (
        <>
          <div style={{ position: "absolute", left: GX - 230, top: 948, width: 460, height: 40, borderRadius: "50%", background: "radial-gradient(closest-side, rgba(8,3,14,.62), rgba(8,3,14,0))", filter: "blur(3px)", transform: `scale(${1 - Math.min(0.25, (G_BOTTOM - gBottom + 40) / 600)})` }} />
          {flipIdx >= 0 ? (
            <SoulFlash name={SOUL_FLIP[flipIdx]} x={GX} bottom={gBottom} h={gH} />
          ) : (
            <Puppet
              name={shrug ? "plain-ghost-shrug" : "plain-ghost"}
              x={GX}
              y={gBottom}
              width={G_W}
              gx={gx}
              gy={gy}
              blink={blink}
              squint={squint}
              blinkSeed="you"
              float={frame >= T.freeze + 4 ? 7 : 0}
              scaleX={scaleX}
              scaleY={scaleY}
              origin={[0.5, 1]}
              breathe={0.01}
            />
          )}

          {/* the price tag hangs beside the ghost; it comes back for the snip */}
          <Hung at={T.price} x={930} y={560} w={452} h={176} seed="price" swing={0.035} period={1.9} exitAt={T.priceExit}>
            <PriceTag frame={frame} snipFlip={99999} snipAt={99999} />
          </Hung>
          {frame >= T.price2 && (
            <Hung at={T.price2} x={930} y={560} w={452} h={176} seed="price2" swing={0.03} period={1.9} exitAt={T.priceExit2}>
              <PriceTag frame={frame} snipFlip={T.snipFlip} snipAt={T.snipAt} />
            </Hung>
          )}
          {frame >= T.snipAt && frame < T.priceExit2 && <HousePiece at={T.snipAt} x={930} y={560} />}
          {frame >= T.snipFlip && frame < T.snipAt + 14 && <Scissors at={T.snipFlip} x={930 + 452 * 0.72} y={650} snipAt={T.snipAt} />}

          {/* the pile of questions */}
          {[1, 2, 3, 4, 0].map((i) => {
            const q = QUESTIONS[i];
            const y = q.onHead ? headTopRest - q.h + 14 : q.y;
            const yOffset = q.onHead && frame < T.answers[0] ? headTop - headTopRest : 0;
            return (
              <Hung
                key={i}
                at={q.at}
                x={q.x}
                y={y}
                w={q.w}
                h={q.h}
                seed={"q" + i}
                swing={0.05 + i * 0.012}
                period={1.5 + i * 0.13}
                freezeAt={T.freeze}
                unfreezeAt={T.answers[0] - 8}
                exitAt={T.answers[i] + 9}
                dropFrom={i === 0 ? 260 : undefined}
                bounce={q.onHead}
                yOffset={yOffset}
              >
                <FeltTag w={q.w} tone={q.font === "mono" ? "night" : "cream"} s={1.15}>
                  <TagText text={q.text} size={q.size} font={q.font} color={q.font === "mono" ? C.mint : C.night} />
                </FeltTag>
                {frame >= T.answers[i] && <AnswerNote at={T.answers[i]} x={q.w - 170} y={q.h - 58} seed={i} />}
              </Hung>
            );
          })}

          {/* where the know-how comes from */}
          <Hung at={T.cab} x={1270} y={240} w={540} h={470} threads={2} seed="cab" swing={0.02} period={2.2} exitAt={T.cabExit}>
            <Cabinet frame={frame} />
          </Hung>
          {frame >= T.rattle[0] + 4 && frame < T.cabExit && (
            <div style={{ position: "absolute", left: 1160, top: 762, width: 760, textAlign: "center", fontFamily: FONT_BODY, fontWeight: 800, fontSize: 29, color: C.cream, textShadow: "0 2px 6px rgba(20,6,20,.85)" }}>
              The prompt tells it to ask before it reads anything.
            </div>
          )}

          {/* nobody types live: questions keep coming, the soul answers them while you doze */}
          {AUTO.map((text, i) => {
            const at = T.auto[i];
            return (
              <Hung key={"auto" + i} at={at} x={1120 + i * 230} y={200 + (i % 2) * 150} w={300} h={130} seed={"auto" + i} swing={0.05} period={1.6 + i * 0.1} exitAt={T.flip - 6 + i * 2}>
                <FeltTag w={300} tone="cream" s={1.05}>
                  <TagText text={text} size={58} color={C.night} />
                </FeltTag>
                {frame >= at + 7 && <AnswerNote at={at + 7} x={150} y={70} seed={i} />}
              </Hung>
            );
          })}

          {/* the sum, still */}
          <Hung at={T.slate} x={980} y={170} w={840} h={420} threads={2} seed="slate" swing={0.015} period={2.4} exitAt={T.slateExit}>
            <Slate />
          </Hung>

          {/* the Wi-Fi question: not covered, no charge */}
          <Hung at={T.wifi} x={1110} y={190} w={580} h={290} seed="wifi" swing={0.045} period={1.7} exitAt={T.curtain - 6}>
            <FeltTag w={580} tone="cream" s={1.15}>
              <TagText text="Can you fix my Wi-Fi?" size={74} color={C.night} />
              <div style={{ height: 92 }} />
            </FeltTag>
            <div style={{ position: "absolute", left: 0, right: 0, top: 150, display: "flex", justifyContent: "center" }}>
              <Stamp at={T.stamp} text="Not covered in this soul." size={42} rot={-6} color={C.berry} />
            </div>
          </Hung>
        </>
      )}

      {/* lines */}
      <Surtitle at={T.freeze + 6} out={T.answers[0] - 4} text="AI agents pay for your know-how." x={160} y={872} w={1600} size={56} />
      <Surtitle at={T.answers[0]} out={T.cab - 2} text="Your soul answers. You don’t." x={160} y={872} w={1600} size={56} />
      <Surtitle at={T.cab + 8} out={T.cabExit} text="Your agent finds your know-how in your old sessions and notes." x={100} y={872} w={1720} size={50} />
      <Surtitle at={T.model} out={T.flip - 2} text="A model writes each answer from your notes. Nobody types live." x={100} y={872} w={1720} size={50} />
      <Surtitle at={T.snipFlip + 2} out={T.priceExit2 - 2} text="Each paid answer: 3.5¢ to the soul, 1.5¢ to the house." x={100} y={872} w={1720} size={52} />
      <Surtitle at={T.stamp + 6} out={T.curtain - 6} text="Not covered? No charge." x={160} y={872} w={1600} size={56} />

      {/* curtain call */}
      {showEnd && (
        <>
          <Hung at={T.e3} x={1000} y={600} w={520} h={100} seed="e3" swing={0.03} period={1.8} hideThreads dropFrom={420}>
            <FeltTag w={520} tone="cream" s={1.15} pad={16}>
              <div style={{ fontFamily: FONT_MONO, fontWeight: 700, fontSize: 44, color: C.night }}>sellyoursoul.dev</div>
            </FeltTag>
          </Hung>
          <Hung at={T.e1} x={990} y={230} w={880} h={156} threads={2} seed="e1" swing={0.015} period={2.3}>
            <FeltHead text="Sell your soul." size={156} color={C.cream} align="left" />
          </Hung>
          <Hung at={T.e2} x={990} y={400} w={880} h={156} threads={2} seed="e2" swing={0.02} period={2.1}>
            <FeltHead text="Sleep on the job." size={156} color={C.amber} align="left" />
          </Hung>
          {frame >= T.small && (
            <div style={{ position: "absolute", left: 0, top: 930, width: W, textAlign: "center", fontFamily: FONT_BODY, fontWeight: 800, fontSize: 36, color: C.cream, textShadow: "0 2px 6px rgba(20,6,20,.85)" }}>
              One afternoon to set up. Payouts are not live yet.
            </div>
          )}
        </>
      )}

      <Finish />

      {/* sound (effects peak-normalized to -1 dBFS) */}
      <Music src="f1-30a.mp3" volume={0.45} fadeOutAt={F1_H_FRAMES - 26} fadeOut={24} duck={[[T.stamp, T.stamp + 14]]} />
      <Sfx src="zip.mp3" at={0} volume={0.32} />
      {HEAD_HITS.map((h, i) => (
        <Sfx key={"b" + i} src="bonk.mp3" at={h} volume={0.42} rate={1 + i * 0.06} />
      ))}
      {QUESTIONS.slice(1).map((q, i) => (
        <Sfx key={"z" + i} src="zip.mp3" at={q.at} volume={0.22} rate={1.1 + i * 0.05} />
      ))}
      <Sfx src="zip.mp3" at={T.price} volume={0.28} />
      <Sfx src="bell.mp3" at={T.freeze} volume={0.45} />
      {T.answers.map((a, i) => (
        <React.Fragment key={"a" + i}>
          <Sfx src="pizz.mp3" at={a} volume={0.38} rate={1 + i * 0.12} />
          <Sfx src="zip.mp3" at={a + 9} volume={0.2} rate={1.2} />
        </React.Fragment>
      ))}
      <Sfx src="zip.mp3" at={T.cab} volume={0.28} rate={0.9} />
      <Sfx src="pizz.mp3" at={T.cab + 5} volume={0.4} rate={0.85} />
      {T.rattle.map((a, i) => (
        <Sfx key={"r" + i} src="jarlid.mp3" at={a} volume={0.3} rate={1.4 + i * 0.1} dur={10} />
      ))}
      <Sfx src="zip.mp3" at={T.cabExit} volume={0.22} rate={1.2} />
      {T.auto.map((a, i) => (
        <React.Fragment key={"au" + i}>
          <Sfx src="zip.mp3" at={a} volume={0.2} rate={1.2 + i * 0.05} />
          <Sfx src="pizz.mp3" at={a + 7} volume={0.32} rate={1.2 + i * 0.1} />
        </React.Fragment>
      ))}
      {SOUL_FLIP.map((_, i) => (
        <Sfx key={"fl" + i} src="bonk.mp3" at={T.flip + i * 3} volume={0.22} rate={0.9 + i * 0.08} />
      ))}
      {SOULS.map((_, i) => (
        <Sfx key={"st" + i} src="stamp.mp3" at={T.rail + 6 + 6 * i} volume={0.3} rate={0.95 + (i % 4) * 0.05} dur={10} />
      ))}
      <Sfx src="zip.mp3" at={T.wanted} volume={0.28} />
      <Sfx src="pizz.mp3" at={T.wanted + 5} volume={0.45} rate={0.9} />
      <Sfx src="zip.mp3" at={T.price2} volume={0.28} />
      <Sfx src="snip.mp3" at={T.snipAt} volume={0.45} />
      <Sfx src="zip.mp3" at={T.snipAt + 6} volume={0.24} />
      <Sfx src="zip.mp3" at={T.slate} volume={0.28} rate={0.85} />
      <Sfx src="pizz.mp3" at={T.slate + 5} volume={0.4} rate={0.8} />
      <Sfx src="zip.mp3" at={T.wifi} volume={0.26} />
      <Sfx src="stamp.mp3" at={T.stamp} volume={0.45} />
      <Sfx src="curtain.mp3" at={T.curtain - 2} volume={0.4} />
      <Sfx src="pizz.mp3" at={T.e1 + 5} volume={0.48} rate={0.75} />
      <Sfx src="pizz.mp3" at={T.e2 + 5} volume={0.48} rate={1.12} />
      <Sfx src="pizz.mp3" at={T.e3 + 5} volume={0.52} rate={1.0} />
    </AbsoluteFill>
  );
};

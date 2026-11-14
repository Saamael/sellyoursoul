import React from "react";
import { AbsoluteFill, Img, useCurrentFrame, useVideoConfig } from "remotion";
import { Puppet } from "../components/Puppet";
import { cut } from "../lib/assets";
import { ensureFonts } from "../lib/fonts";
import { springTrack } from "../lib/physics";
import { C, FONT_BODY, FONT_MONO } from "../lib/tokens";
import { Backdrop, Curtain, FeltHead, FeltTag, Finish, Hung, Music, Sfx, Stamp, Surtitle, TagText, curtainAmount } from "./kit";

ensureFonts();

// Film 1, "Quick question?" (why sell). 9:16, 14.0 s at 24 fps = 336 frames. One beat = 12 frames (120 BPM).
export const F1_V_FRAMES = 336;

// the ghost (your soul)
const GX = 540;
const G_BOTTOM = 1262;
const G_W = 700;

type Q = { text: string; at: number; x: number; y: number; w: number; h: number; font: "display" | "mono"; size: number; onHead?: boolean };
const QUESTIONS: Q[] = [
  { text: "Quick question?", at: -1, x: 268, y: 0, w: 544, h: 168, font: "display", size: 78, onHead: true }, // y set from the head
  { text: "Can I pick your brain?", at: 14, x: 36, y: 300, w: 470, h: 214, font: "display", size: 68 },
  { text: "Just one thing?", at: 20, x: 590, y: 330, w: 452, h: 168, font: "display", size: 70 },
  { text: 'ask_soul: "Rush fee?"', at: 26, x: 64, y: 226, w: 560, h: 116, font: "mono", size: 34 },
  { text: "Free advice?", at: 32, x: 616, y: 234, w: 404, h: 150, font: "display", size: 68 },
];

// beats (frames)
const PRICE_AT = 42; // the price tag drops; it lands at +5 = 47
const FREEZE = 47;
const ANSWER_AT = [86, 98, 110, 122, 134];
const FLIP_AT = 146;
const SNIP_FLIP = 170;
const SNIP_AT = 182;
const WIFI_AT = 204;
const SHRUG_AT = 224;
const STAMP_AT = 232;
const CURTAIN_AT = 256;
const OPEN_AT = 316;
const LOOP_TAG_AT = 334; // frame 335 equals frame 0
const HEAD_HITS = [3, 18, 24, 30, 36];

export const SOUL_FLIP = ["soul-golden-hour", "soul-mise-en-place", "soul-low-end", "soul-quiet-ledger", "soul-green-thumb", "soul-grain"] as const;

/** The ghost's squash, sink and stretch at a frame. */
export function ghostState(frame: number, fps: number, openAt: number = OPEN_AT) {
  let squash = 0;
  let sink = 0;
  for (const h of HEAD_HITS) {
    const l = frame - h;
    if (l >= 0) {
      sink += 22;
      squash += 0.12 * Math.exp(-l / 3.4) * (l < 12 ? 1 : 0.3);
    }
  }
  if (frame >= PRICE_AT - 4) {
    const up = springTrack({ frames: 40, fps, from: 1, to: 0, period: 0.42, damping: 0.5 });
    sink *= up[Math.min(39, frame - (PRICE_AT - 4))];
  }
  if (frame >= openAt) {
    squash = 0;
    sink = 0;
  }
  const stretch = frame >= PRICE_AT - 4 && frame < PRICE_AT + 8 ? 0.08 * Math.sin(((frame - (PRICE_AT - 4)) / 12) * Math.PI) : 0;
  const scaleX = 1 + squash * 0.7 - stretch * 0.5;
  const scaleY = 1 - squash + stretch;
  return { sink, scaleX, scaleY };
}

export const F1QuickQuestionV: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const gAsset = cut("plain-ghost");
  const gH = (G_W * gAsset.h) / gAsset.w;
  const { sink, scaleX, scaleY } = ghostState(frame, fps);
  const gBottom = G_BOTTOM + sink;
  const headTopRest = G_BOTTOM - gH + gH * 0.03;
  const headTop = gBottom - gH * scaleY + gH * 0.03 * scaleY;

  // gaze
  let gx = 0,
    gy = -0.85;
  if (frame >= FREEZE + 6) [gx, gy] = [0, 0.15];
  if (frame >= ANSWER_AT[0] - 2 && frame < FLIP_AT) {
    const idx = Math.min(ANSWER_AT.length - 1, Math.max(0, Math.floor((frame - ANSWER_AT[0] + 2) / 12)));
    const q = QUESTIONS[idx];
    gx = Math.max(-1, Math.min(1, (q.x + q.w / 2 - GX) / 380));
    gy = -0.8;
  }
  if (frame >= FLIP_AT) [gx, gy] = [0.1, 0.15];
  if (frame >= SNIP_FLIP) [gx, gy] = [0.8, 0.3];
  if (frame >= WIFI_AT + 4) [gx, gy] = [-0.75, -0.55];
  if (frame >= SHRUG_AT + 2) [gx, gy] = [0.05, 0.25];
  if (frame >= CURTAIN_AT + 8) [gx, gy] = [0, 0.2];
  if (frame >= LOOP_TAG_AT - 8) [gx, gy] = [0, -0.85];

  let blink: number | undefined;
  let squint: number | undefined;
  for (const h of HEAD_HITS) if (frame >= h && frame < h + 7) squint = 1;
  if (frame >= 62 && frame < 68) blink = frame < 64 ? 0.6 : frame < 66 ? 1 : 0.45;
  if (frame >= 286 && frame < OPEN_AT) blink = Math.min(0.94, (frame - 286) / 16); // dozing off: sleep on the job
  if (frame >= OPEN_AT) blink = 0;

  const shrug = frame >= SHRUG_AT && frame < SHRUG_AT + 24;
  const flipIdx = frame >= FLIP_AT && frame < FLIP_AT + SOUL_FLIP.length * 3 ? Math.floor((frame - FLIP_AT) / 3) : -1;

  const ck = curtainAmount(frame, CURTAIN_AT, OPEN_AT);
  const showEnd = frame >= CURTAIN_AT + 8 && frame < OPEN_AT + 8;

  return (
    <AbsoluteFill style={{ background: C.nightDeep, overflow: "hidden" }}>
      <Backdrop tone="night" spot={{ x: GX, w: 1040, h: 1580, opacity: 0.18 }} pool={{ x: GX, y: 1470, rx: 380, ry: 62, opacity: 0.32 }} floorY={1460} glow={{ x: 0.5, y: 0.44 }} />
      <Curtain close={ck} fmt="v" />

      {/* end card: the URL tag hangs behind the ghost so its thread passes behind it */}
      {showEnd && (
        <Hung at={290} x={300} y={1282} w={480} h={100} seed="e3" swing={0.03} period={1.8} exitAt={OPEN_AT - 4} hideThreads dropFrom={420}>
          <FeltTag w={480} tone="cream" s={1.1} pad={16}>
            <div style={{ fontFamily: FONT_MONO, fontWeight: 700, fontSize: 40, color: C.night }}>sellyoursoul.dev</div>
          </FeltTag>
        </Hung>
      )}

      {/* the floor shadow */}
      <div
        style={{
          position: "absolute",
          left: GX - 240,
          top: 1448,
          width: 480,
          height: 46,
          borderRadius: "50%",
          background: "radial-gradient(closest-side, rgba(8,3,14,.62), rgba(8,3,14,0))",
          filter: "blur(3px)",
          transform: `scale(${1 - Math.min(0.25, (G_BOTTOM - gBottom + 40) / 600)})`,
        }}
      />

      {/* the ghost (your soul), or a trade soul during the prop flip */}
      {flipIdx >= 0 ? (
        <SoulFlash name={SOUL_FLIP[flipIdx]} x={GX} bottom={gBottom} />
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
          float={frame >= FREEZE + 4 && frame < LOOP_TAG_AT - 10 ? 8 : 0}
          scaleX={scaleX}
          scaleY={scaleY}
          origin={[0.5, 1]}
          breathe={0.01}
        />
      )}

      {/* the price tag hangs beside the ghost like a price label */}
      <Hung at={PRICE_AT} x={594} y={1000} w={452} h={176} seed="price" swing={0.035} period={1.9} exitAt={CURTAIN_AT - 6}>
        <PriceTag frame={frame} />
      </Hung>
      {frame >= SNIP_AT && <HousePiece at={SNIP_AT} x={594} y={1000} />}
      {frame >= SNIP_FLIP && frame < SNIP_AT + 14 && <Scissors at={SNIP_FLIP} x={594 + 452 * 0.72} y={1090} />}

      {/* the pile of questions */}
      {[1, 2, 3, 4, 0].map((i) => {
        const q = QUESTIONS[i];
        const y = q.onHead ? headTopRest - q.h + 14 : q.y;
        const yOffset = q.onHead && frame < ANSWER_AT[0] ? headTop - headTopRest : 0;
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
            freezeAt={FREEZE}
            unfreezeAt={ANSWER_AT[0] - 8}
            exitAt={ANSWER_AT[i] + 9}
            dropFrom={i === 0 ? 300 : undefined}
            bounce={q.onHead}
            yOffset={yOffset}
          >
            <FeltTag w={q.w} tone={q.font === "mono" ? "night" : "cream"} s={1.15}>
              <TagText text={q.text} size={q.size} font={q.font} color={q.font === "mono" ? C.mint : C.night} />
            </FeltTag>
            {frame >= ANSWER_AT[i] && <AnswerNote at={ANSWER_AT[i]} x={q.w - 170} y={q.h - 58} seed={i} />}
          </Hung>
        );
      })}

      {/* the Wi-Fi question: not covered, no charge */}
      <Hung at={WIFI_AT} x={60} y={262} w={520} h={290} seed="wifi" swing={0.045} period={1.7} exitAt={CURTAIN_AT - 6}>
        <FeltTag w={520} tone="cream" s={1.15}>
          <TagText text="Can you fix my Wi-Fi?" size={70} color={C.night} />
          <div style={{ height: 92 }} />
        </FeltTag>
        <div style={{ position: "absolute", left: 0, right: 0, top: 150, display: "flex", justifyContent: "center" }}>
          <Stamp at={STAMP_AT} text="Not covered in this soul." size={41} rot={-6} color={C.berry} />
        </div>
      </Hung>

      {/* lines (surtitles) */}
      <Surtitle at={FREEZE + 6} out={ANSWER_AT[0] - 4} text="AI agents pay for your know-how." x={40} y={1296} w={1000} size={56} />
      <Surtitle at={ANSWER_AT[0]} out={FLIP_AT + 16} text="Your soul answers. You don’t." x={40} y={1296} w={1000} size={56} />
      <Surtitle at={SNIP_FLIP + 2} out={WIFI_AT - 2} text="Each paid answer: 3.5¢ to the soul, 1.5¢ to the house." x={50} y={1284} w={980} size={46} />
      <Surtitle at={STAMP_AT + 6} out={CURTAIN_AT - 6} text="Not covered? No charge." x={40} y={1296} w={1000} size={56} />

      {/* end card */}
      {showEnd && (
        <>
          <Hung at={268} x={40} y={272} w={1000} h={140} threads={2} seed="e1" swing={0.015} period={2.3} exitAt={OPEN_AT - 4}>
            <FeltHead text="Sell your soul." size={140} color={C.cream} />
          </Hung>
          <Hung at={280} x={40} y={420} w={1000} h={140} threads={2} seed="e2" swing={0.02} period={2.1} exitAt={OPEN_AT - 4}>
            <FeltHead text="Sleep on the job." size={140} color={C.amber} />
          </Hung>
          {frame >= 298 && frame < OPEN_AT + 2 && (
            <div style={{ position: "absolute", left: 40, top: 1394, width: 1000, textAlign: "center", fontFamily: FONT_BODY, fontWeight: 800, fontSize: 33, color: C.cream, textShadow: "0 2px 6px rgba(20,6,20,.8)" }}>
              One afternoon to set up. Payouts are not live yet.
            </div>
          )}
        </>
      )}

      {/* the loop seam: frame 335 equals frame 0 */}
      {frame >= LOOP_TAG_AT && (
        <Hung at={LOOP_TAG_AT} x={QUESTIONS[0].x} y={headTopRest - QUESTIONS[0].h + 14} w={QUESTIONS[0].w} h={QUESTIONS[0].h} seed="q0" dropFrom={300} bounce>
          <FeltTag w={QUESTIONS[0].w} tone="cream" s={1.15}>
            <TagText text={QUESTIONS[0].text} size={QUESTIONS[0].size} color={C.night} />
          </FeltTag>
        </Hung>
      )}

      <Finish />

      {/* sound */}
      <Music src="f1-15a.mp3" volume={0.45} fadeOutAt={F1_V_FRAMES - 10} duck={[[STAMP_AT, STAMP_AT + 14]]} />
      <Sfx src="zip.mp3" at={0} volume={0.32} />
      {HEAD_HITS.map((h, i) => (
        <Sfx key={"b" + i} src="bonk.mp3" at={h} volume={0.42} rate={1 + i * 0.06} />
      ))}
      {QUESTIONS.slice(1).map((q, i) => (
        <Sfx key={"z" + i} src="zip.mp3" at={q.at} volume={0.22} rate={1.1 + i * 0.05} />
      ))}
      <Sfx src="zip.mp3" at={PRICE_AT} volume={0.28} />
      <Sfx src="bell.mp3" at={FREEZE} volume={0.45} />
      {ANSWER_AT.map((a, i) => (
        <React.Fragment key={"a" + i}>
          <Sfx src="pizz.mp3" at={a} volume={0.38} rate={1 + i * 0.12} />
          <Sfx src="zip.mp3" at={a + 9} volume={0.2} rate={1.2} />
        </React.Fragment>
      ))}
      {SOUL_FLIP.map((_, i) => (
        <Sfx key={"fl" + i} src="bonk.mp3" at={FLIP_AT + i * 3} volume={0.22} rate={0.9 + i * 0.08} />
      ))}
      <Sfx src="snip.mp3" at={SNIP_AT} volume={0.45} />
      <Sfx src="zip.mp3" at={SNIP_AT + 6} volume={0.24} />
      <Sfx src="zip.mp3" at={WIFI_AT} volume={0.26} />
      <Sfx src="stamp.mp3" at={STAMP_AT} volume={0.45} />
      <Sfx src="curtain.mp3" at={CURTAIN_AT - 2} volume={0.4} />
      <Sfx src="pizz.mp3" at={273} volume={0.48} rate={0.75} />
      <Sfx src="pizz.mp3" at={285} volume={0.48} rate={1.12} />
      <Sfx src="pizz.mp3" at={295} volume={0.52} rate={1.0} />
      <Sfx src="curtain.mp3" at={OPEN_AT} volume={0.22} rate={1.25} />
      <Sfx src="zip.mp3" at={LOOP_TAG_AT - 1} volume={0.32} />
    </AbsoluteFill>
  );
};

/** A small mint answer card pinned to a tag: the soul's answer (stitched lines, no words). */
export const AnswerNote: React.FC<{ at: number; x: number; y: number; seed: number }> = ({ at, x, y, seed }) => {
  const frame = useCurrentFrame();
  const l = frame - at;
  const k = Math.min(1, l / 3);
  const sc = 1.4 - 0.4 * k;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: 190, transform: `rotate(${seed % 2 ? 7 : -6}deg) scale(${sc})`, opacity: Math.min(1, l / 2 + 0.3) }}>
      <FeltTag w={190} tone="mint" s={0.85} pad={14} eyelet={false}>
        {[0.92, 0.7, 0.82].map((wk, i) => (
          <div key={i} style={{ height: 0, borderTop: "6px dashed rgba(22,63,52,.6)", width: `${wk * 100}%`, margin: "9px auto" }} />
        ))}
      </FeltTag>
    </div>
  );
};

/** The price tag: "5¢ an answer.", then it flips to show the split with a stitched cut line. */
export const PriceTag: React.FC<{ frame: number; snipFlip?: number; snipAt?: number }> = ({ frame, snipFlip = SNIP_FLIP, snipAt = SNIP_AT }) => {
  const flip = frame >= snipFlip && frame < snipFlip + 8 ? Math.abs(Math.cos(((frame - snipFlip) / 8) * Math.PI)) : 1;
  const back = frame >= snipFlip + 4;
  const cutDone = frame >= snipAt;
  return (
    <div style={{ transform: `scaleX(${Math.max(0.04, flip)})`, transformOrigin: "50% 50%" }}>
      {!back ? (
        <FeltTag w={452} tone="amber" s={1.2}>
          <TagText text="5¢ an answer." size={84} color="#3d2406" />
        </FeltTag>
      ) : (
        <div style={{ position: "relative", width: cutDone ? 452 * 0.72 : 452, overflow: "hidden" }}>
          <SplitFace />
        </div>
      )}
    </div>
  );
};

export const SplitFace: React.FC = () => (
  <FeltTag w={452} tone="amber" s={1.2} style={{ textAlign: "left" }}>
    <div style={{ display: "flex", alignItems: "center", height: 98 }}>
      <div style={{ width: 452 * 0.72 - 40, textAlign: "center" }}>
        <TagText text="3.5¢" size={84} color="#3d2406" />
        <div style={{ fontFamily: FONT_BODY, fontWeight: 800, fontSize: 24, color: "#3d2406", marginTop: 2 }}>to the soul</div>
      </div>
      <div style={{ width: 0, height: 112, borderLeft: "5px dashed rgba(61,36,6,.55)" }} />
      <div style={{ flex: 1, textAlign: "center" }}>
        <TagText text="1.5¢" size={46} color="#3d2406" />
        <div style={{ fontFamily: FONT_BODY, fontWeight: 800, fontSize: 17, color: "#3d2406" }}>to the house</div>
      </div>
    </div>
  </FeltTag>
);

/** The 1.5¢ piece after the snip, hoisted up and out to the house. */
export const HousePiece: React.FC<{ at: number; x: number; y: number }> = ({ at, x, y }) => {
  const frame = useCurrentFrame();
  const l = frame - at;
  if (l > 36) return null;
  const up = l < 5 ? l * 3 : 15 + Math.pow(l - 5, 2) * 2.6;
  const rot = Math.min(12, l * 0.9);
  const cutX = 452 * 0.72;
  return (
    <div style={{ position: "absolute", left: x + cutX, top: y + 30 - up, width: 452 - cutX, height: 200, overflow: "hidden", transform: `rotate(${rot}deg)`, transformOrigin: "50% 0%" }}>
      <div style={{ position: "absolute", left: -cutX, top: 0 }}>
        <SplitFace />
      </div>
    </div>
  );
};

export const Scissors: React.FC<{ at: number; x: number; y: number; snipAt?: number }> = ({ at, x, y, snipAt = SNIP_AT }) => {
  const frame = useCurrentFrame();
  const a = cut("prop-scissors");
  const l = frame - at;
  const inK = Math.min(1, l / 8);
  const outK = frame >= snipAt + 4 ? Math.min(1, (frame - snipAt - 4) / 8) : 0;
  const dy = (1 - inK) * 520 + outK * 640;
  const w = 290;
  const h = (w * a.h) / a.w;
  const closeK = frame >= snipAt - 2 && frame < snipAt + 3 ? 1 : 0;
  return (
    <div style={{ position: "absolute", left: x - w / 2, top: y - h * 0.25 + dy, width: w, height: h, transform: `rotate(${-8 + closeK * 7}deg) scaleX(${1 - closeK * 0.1})` }}>
      <Img src={a.src} style={{ width: "100%", height: "100%" }} />
    </div>
  );
};

/** A soul from the cast, flashed for 3 frames during the trade flip. */
export const SoulFlash: React.FC<{ name: (typeof SOUL_FLIP)[number]; x: number; bottom: number; h?: number }> = ({ name, x, bottom, h = 700 }) => {
  const a = cut(name);
  // the soul renders are framed smaller than the house ghost: scale by height to match the body
  const w = (h * a.w) / a.h;
  return <Puppet name={name} x={x} y={bottom + 14} width={w} gx={0} gy={0.1} step={1} blink={0} />;
};

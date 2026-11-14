import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { ensureFonts } from "../lib/fonts";
import { C, FONT_BODY } from "../lib/tokens";
import { Backdrop, FeltHead, Finish, Sfx } from "./kit";

ensureFonts();

// A listening menu: five music options (15 s each, levelled to the same loudness) and the
// three effects the calm Film 1 would use. The founder picks by ear.
const OPTIONS = [
  { key: "A", name: "Lo-fi jazz", note: "upright bass, brushed drums, soft Rhodes; late-night, unhurried" },
  { key: "B", name: "Sly tango", note: "bandoneon and piano; elegant, a little devilish" },
  { key: "C", name: "Heist jazz trio", note: "muted trumpet, bass, brushes; wry and sly" },
  { key: "D", name: "Felt piano", note: "solo soft piano; calm, intimate, a little wistful" },
  { key: "E", name: "Warm acoustic", note: "fingerpicked nylon guitar, bass, shaker; calm and sunny" },
];
const FX = [
  { name: "Tag lands", note: "a soft felt thump (instead of the old cartoon bonk)", src: "stamp.mp3", rate: 0.85 },
  { name: "Price tag", note: "one shop bell", src: "bell.mp3", rate: 1 },
  { name: "Curtain", note: "the curtain call", src: "curtain.mp3", rate: 1 },
];
const SEG = 360;
const FXSEG = 60;
export const SOUND_MENU_FRAMES = OPTIONS.length * SEG + FX.length * FXSEG;

export const SoundMenu: React.FC = () => {
  const f = useCurrentFrame();
  const inMusic = f < OPTIONS.length * SEG;
  const i = inMusic ? Math.floor(f / SEG) : Math.floor((f - OPTIONS.length * SEG) / FXSEG);
  const local = inMusic ? f - i * SEG : f - OPTIONS.length * SEG - i * FXSEG;
  const len = inMusic ? SEG : FXSEG;
  const title = inMusic ? `${OPTIONS[i].key} · ${OPTIONS[i].name}` : `Effect · ${FX[i].name}`;
  const note = inMusic ? OPTIONS[i].note : FX[i].note;
  return (
    <AbsoluteFill style={{ background: C.nightDeep }}>
      <Backdrop tone="night" glow={{ x: 0.5, y: 0.45 }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 210, textAlign: "center" }}>
        <FeltHead text={title} size={110} color={inMusic ? C.cream : C.amber} />
      </div>
      <div style={{ position: "absolute", left: 120, right: 120, top: 380, textAlign: "center", fontFamily: FONT_BODY, fontWeight: 700, fontSize: 34, color: C.lilacText }}>{note}</div>
      <div style={{ position: "absolute", left: 240, right: 240, top: 500, height: 10, borderRadius: 5, background: "rgba(255,255,255,.12)" }}>
        <div style={{ width: `${(local / len) * 100}%`, height: "100%", borderRadius: 5, background: C.amber }} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 560, textAlign: "center", fontFamily: FONT_BODY, fontWeight: 700, fontSize: 26, color: "rgba(216,200,234,.7)" }}>
        {inMusic ? `music option ${i + 1} of ${OPTIONS.length}` : "the only three effects in the calm Film 1"}
      </div>
      <Finish vignette={0.5} grain={0.1} />
      {OPTIONS.map((o, k) => (
        <Sequence key={o.key} from={k * SEG} durationInFrames={SEG} layout="none">
          <Audio src={staticFile(`v3/menu/${o.key}.mp3`)} volume={(t) => Math.min(1, t / 6, (SEG - t) / 10)} />
        </Sequence>
      ))}
      {FX.map((x, k) => (
        <Sfx key={x.name} src={x.src} at={OPTIONS.length * SEG + k * FXSEG + 6} volume={0.6} rate={x.rate} dur={50} />
      ))}
    </AbsoluteFill>
  );
};

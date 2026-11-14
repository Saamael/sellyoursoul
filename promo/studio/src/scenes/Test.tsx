import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { Grain, LightPool, NightBackdrop, Spotlight, Vignette, flicker } from "../components/Atmos";
import { Hang } from "../components/Hang";
import { Puppet } from "../components/Puppet";
import { StopMotion, range } from "../components/StopMotion";
import { FeltType } from "../components/FeltType";
import { Badge, FeltPanel, Patch } from "../components/FeltUI";
import { cut } from "../lib/assets";
import { ensureFonts } from "../lib/fonts";
import { pendulum } from "../lib/physics";
import { C, FONT_BODY, FONT_DISPLAY } from "../lib/tokens";

ensureFonts();

export const Test: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const v = height > width;
  const th = pendulum({ frames: durationInFrames, fps, period: 2.0, damping: 0.1, theta0: 0.35, wind: 0.03, seed: "t" });
  const soul = cut("soul-lightkeeper");
  const sw = v ? 380 : 330;
  const sh = (sw * soul.h) / soul.w;
  const fl = flicker(frame, fps);
  const gx = Math.sin(frame / 30) * 0.8;
  return (
    <AbsoluteFill style={{ background: C.nightDeep }}>
      <NightBackdrop />
      <Spotlight x={v ? 540 : 1350} width={v ? 900 : 800} height={v ? 1500 : 1000} />
      <LightPool x={v ? 330 : 610} y={v ? 1230 : 640} r={260 * fl} opacity={0.32 * fl} />
      <Puppet name="house-ghost" x={v ? 540 : 700} y={v ? 1600 : 980} width={v ? 760 : 620} gx={gx} gy={0.1} float={14} shadow />
      <Hang x={v ? 820 : 1350} y={0} length={v ? 420 : 160} theta={th[frame]} childWidth={sw} childHeight={sh} tie={[0.47, 0.06]} ring>
        <Puppet name="soul-lightkeeper" x={sw / 2} y={sh} width={sw} gx={-gx} step={2} />
      </Hang>
      <StopMotion clip="skeleton-closet" seq={range(1, 48)} width={v ? 340 : 300} x={v ? 220 : 220} y={v ? 1880 : 1060} aspect={1044 / 799} />
      <div style={{ position: "absolute", left: v ? 70 : 110, top: v ? 170 : 120 }}>
        <FeltType text="Sell your soul." size={v ? 150 : 140} at={4} />
        <FeltType text="Keep your secrets." size={v ? 150 : 140} at={22} color={C.amber} />
      </div>
      <div style={{ position: "absolute", left: v ? 74 : 114, top: v ? 520 : 440, width: v ? 900 : 700, fontFamily: FONT_BODY, fontWeight: 700, fontSize: 36, color: C.lilacText }}>
        AI agents pay 5¢ an answer to consult a real expert’s know-how.
      </div>
      <div style={{ position: "absolute", left: v ? 80 : 120, top: v ? 640 : 560 }}>
        <Patch label="Sell your soul" s={1.2} press={frame > 100 && frame < 106 ? 1 : 0} />
        <span style={{ display: "inline-block", width: 30 }} />
        <Badge kind="verified" s={1.4} />
      </div>
      <div style={{ position: "absolute", left: v ? 560 : 1450, top: v ? 700 : 600, width: 420 }}>
        <FeltPanel s={1}>
          <div style={{ padding: 34, fontFamily: FONT_BODY, fontSize: 24, lineHeight: 1.45 }}>
            <div style={{ fontFamily: FONT_DISPLAY, fontSize: 40, marginBottom: 8 }}>The Lightkeeper answers</div>
            Treat it as a rush. Take your normal price and add 50%, as its own line on the quote.
          </div>
        </FeltPanel>
      </div>
      <Vignette />
      <Grain />
    </AbsoluteFill>
  );
};

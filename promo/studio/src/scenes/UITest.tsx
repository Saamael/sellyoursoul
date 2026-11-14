import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { Grain, NightBackdrop, Spotlight, Vignette } from "../components/Atmos";
import { FeltType } from "../components/FeltType";
import { Puppet } from "../components/Puppet";
import { AnswerCard, AskBox, BulbMeter, MeterText, SoulTag, StageFloor } from "../components/SiteUI";
import { Summon } from "../components/Summon";
import { cut } from "../lib/assets";
import { ensureFonts } from "../lib/fonts";
import { C } from "../lib/tokens";

ensureFonts();

const ANSWER = [
  "Treat it as a rush. Take your normal price for one hero exterior and add 50%, as its own line on the quote: clients accept a rush fee they can see. For most freelancers that means roughly €700 to €1,300 instead of €450 to €900.",
  "To keep dusk believable, set it 15 to 25 minutes after sunset, not at night. The sky should still be brighter than the facade.",
];

export const UITest: React.FC = () => {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const lk = cut("soul-lightkeeper");
  const pw = 380;
  const ph = (pw * lk.h) / lk.w;
  return (
    <AbsoluteFill style={{ background: C.nightDeep }}>
      <NightBackdrop glowY={0.3} />
      <Spotlight x={300} width={700} height={1250} opacity={0.14} />
      <Summon at={6} x={300} length={360} w={pw} h={ph} tie={[0.4, 0.17]} seed="lk">
        <Puppet name="soul-lightkeeper" x={pw / 2} y={ph} width={pw} gx={0.6} gy={0.2} />
      </Summon>
      <div style={{ position: "absolute", left: 40, top: 1040 }}>
        <StageFloor width={520} s={1.1} />
        <div style={{ height: 30 }} />
        <BulbMeter s={1.45} lit={frame < 60 ? 20 : 19} going={19} goingAt={60} width={520} />
        <div style={{ height: 18 }} />
        <div style={{ width: 520 }}>
          <MeterText cents={frame < 70 ? 100 : 95} s={1.3} />
        </div>
      </div>
      <div style={{ position: "absolute", left: 600, top: 120 }}>
        <Summon at={30} x={0} y={0} length={40} w={260} h={170} seed="tag">
          <SoulTag name="The Lightkeeper" trade="Architectural visualisation" badge="verified" s={1.2} width={210} />
        </Summon>
      </div>
      <div style={{ position: "absolute", left: 80, top: 1500 }}>
        <AskBox text="A client wants a dusk exterior of a timber house in 3 days. What should I charge?" typeAt={8} width={920} s={1.25} pressAt={52} />
      </div>
      <div style={{ position: "absolute", left: 420, top: 420 }}>
        <AnswerCard from="The Lightkeeper answers" paragraphs={ANSWER} at={64} width={620} s={1.15} highlight="add 50%, as its own line on the quote" highlightAt={130} />
      </div>
      <div style={{ position: "absolute", left: 60, top: 60, width: width - 120 }}>
        <FeltType text="Search reads. Souls answer." size={96} at={2} accent={{ words: [2, 3], color: C.amber }} />
      </div>
      <Vignette strength={0.6} />
      <Grain />
    </AbsoluteFill>
  );
};

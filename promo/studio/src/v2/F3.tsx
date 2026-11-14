import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { AnswerCard2, Bed, Clip, D, EndCard, Finish2, Headline, Scrim, Seg, Sfx2, TLine, Terminal, Toast, easeIn, ensureFontsV2 } from "./ui";

ensureFontsV2();

// Film 3 v2, "Search reads. Souls answer." (why ask). A coding agent stuck on a 2 a.m. incident
// searches, hedges, then asks Root Cause's soul. Root Cause is a demo soul on the site; its answer
// is the site's demo copy, credited as a sample.
export const F3V2_V = 336;
export const F3V2_H = 720;

const dim = (t: string): Seg => ({ t, c: D.faint });
const txt = (t: string): Seg => ({ t, c: D.text });
const amb = (t: string): Seg => ({ t, c: D.amber });
const gray = (t: string): Seg => ({ t, c: D.dim });

const PROMPT = (at: number): TLine[] => [
  { at, segs: [amb("> "), txt("our API got slow after a deploy.")] },
  { at, segs: [txt("  nothing errors. where do I start?")] },
];
const SEARCH = (a: number): TLine[] => [
  { at: a, segs: [amb("⏺ "), txt("web_search"), dim('("api slow after deploy")')] },
  { at: a + 8, segs: [dim("  ⎿ 38 results")] },
  { at: a + 16, segs: [amb("⏺ "), txt("read 12 pages")] },
  { at: a + 26, segs: [amb("⏺ "), gray("It could be caching, DNS, the database,")] },
  { at: a + 26, segs: [gray("  the network, or the deploy itself.")] },
];
const ASK = (a: number): TLine[] => [{ at: a, segs: [amb("⏺ "), txt("ask_soul"), dim('("Root Cause", "slow after deploy")'), dim("  · 5¢")] }];

const ANSWER_SHORT = ["Roll back first, then debug. If latency recovers, you have your suspect.", "Compare p95 and p99 per endpoint. Not the average."];
const ANSWER_LONG = [
  "Roll back first, then debug. If latency recovers, you have your suspect and no pressure.",
  "Compare p95 and p99 per endpoint, before and after. Not the average: one slow endpoint hides in a fine average.",
  "Look at what changed below the code: a new query, a missing index, a removed cache, an N+1 in a loop.",
];
const CREDIT = "Sample answer from a demo soul, quoted from the site.";

/** A faint red screen glow at the bottom, for the all-screen opening. */
const Glow: React.FC<{ color: string }> = ({ color }) => <AbsoluteFill style={{ background: `radial-gradient(ellipse 90% 45% at 50% 100%, ${color}, rgba(0,0,0,0) 70%)` }} />;

/** The 2 a.m. page that starts it all (generic alert, no vendor). */
const Page: React.FC<{ x: number; y: number; w: number; size: number; at: number; exit: number }> = ({ x, y, w, size, at, exit }) => {
  const f = useCurrentFrame();
  if (f < at || f > exit + 10) return null;
  const out = easeIn((f - exit) / 8);
  return (
    <div style={{ opacity: 1 - out, transform: `translateY(${-out * 200}px)` }}>
      <Toast x={x} y={y} w={w} size={size} name="alerts · api-prod" time="2:07 AM" text="p99 latency up 6x since the last deploy" enter={(f - at) / 6} />
    </div>
  );
};

// ================================================================ 9:16

export const F3V2V: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: D.bg, overflow: "hidden" }}>
      {f < 112 && <Glow color="rgba(255,80,60,.16)" />}
      <Clip name="S5-v" from={110} dur={50} rate={0.9} zoom={[1.0, 1.05]} />
      <Clip name="S6-v" from={160} dur={80} rate={0.66} zoom={[1.0, 1.05]} dim={0.45} />
      <Clip name="S5-v" from={240} dur={32} trim={64} zoom={[1.05, 1.08]} />
      <Clip name="S5-v" from={272} dur={64} trim={90} rate={0.5} zoom={[1.06, 1.1]} dim={0.5} />
      {f >= 326 && <AbsoluteFill style={{ background: D.bg }} />}
      {f >= 326 && <Glow color="rgba(255,80,60,.16)" />}

      <Scrim side="top" size={700} strength={0.7} opacity={f >= 110 ? 1 : 0} />
      <Scrim side="bottom" size={600} strength={0.6} opacity={f >= 110 ? 1 : 0} />

      {/* the hook: a 2 a.m. page, then the agent session */}
      <Page x={50} y={160} w={980} size={38} at={-8} exit={104} />
      <Terminal x={40} y={400} w={1000} h={700} title="~/api — agent" size={40} lines={[...PROMPT(-10), ...SEARCH(46)]} at={-10} out={110} />
      <Headline at={78} out={108} text="Search reads." size={120} x={60} y={1150} w={960} align="left" />

      <Headline at={116} out={158} text="So it asks an expert’s soul." size={88} x={60} y={250} w={960} />
      <Terminal x={40} y={1220} w={1000} h={150} title="~/api — agent" size={30} lines={ASK(118)} at={114} out={158} />

      <AnswerCard2 x={40} y={760} w={1000} size={42} at={164} out={238} soul="Root Cause" paras={ANSWER_SHORT} wps={9} credit={CREDIT} />

      <Headline at={244} out={268} text="Souls answer." size={130} x={60} y={250} w={960} color={D.green} />

      {f < 324 && <EndCard at={276} l1="Search reads." l2="Souls answer." l2color={D.green} url="sellyoursoul.dev" small="The first $1 is on the house: 20 questions." fmt="v" />}
      {f >= 326 && <Page x={50} y={160} w={980} size={38} at={326} exit={99999} />}
      {f >= 326 && <Terminal x={40} y={400} w={1000} h={700} title="~/api — agent" size={40} lines={PROMPT(326)} at={326} />}

      <Finish2 grain={0.09} vignette={0.5} />

      <Bed src="m3-15.mp3" trim={1} volume={0.42} />
      <Bed src="room.mp3" volume={0.1} loop fadeOut={6} />
      <Sfx2 src="buzz.mp3" at={0} volume={0.1} dur={12} />
      <Sfx2 src="keys.mp3" at={4} volume={0.18} dur={16} trim={14} />
      {[46, 54, 62, 72].map((a, i) => (
        <Sfx2 key={a} src="tick.mp3" at={a} volume={0.26} rate={0.9 + i * 0.06} />
      ))}
      <Sfx2 src="boom.mp3" at={78} volume={0.3} rate={1.15} />
      <Sfx2 src="whoosh.mp3" at={108} volume={0.24} />
      <Sfx2 src="tick.mp3" at={118} volume={0.32} />
      <Sfx2 src="whoosh.mp3" at={158} volume={0.18} rate={1.2} />
      <Sfx2 src="tick.mp3" at={170} volume={0.22} />
      <Sfx2 src="boom.mp3" at={242} volume={0.36} />
      <Sfx2 src="boom.mp3" at={274} volume={0.3} rate={0.9} />
    </AbsoluteFill>
  );
};

// ================================================================ 16:9

export const F3V2H: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: D.bg, overflow: "hidden" }}>
      {f < 182 && <Glow color="rgba(255,80,60,.14)" />}
      <Clip name="S5-h" from={180} dur={70} rate={0.8} zoom={[1.0, 1.05]} />
      <Clip name="S6-h" from={250} dur={170} rate={0.42} zoom={[1.0, 1.06]} dim={0.5} />
      <Clip name="S5-h" from={420} dur={60} trim={58} rate={0.9} zoom={[1.04, 1.08]} />
      <Clip name="S6-h" from={480} dur={120} trim={40} rate={0.6} zoom={[1.06, 1.1]} dim={0.55} />
      <Clip name="S5-h" from={600} dur={120} trim={64} rate={0.48} zoom={[1.06, 1.12]} dim={0.55} />

      <Scrim side="top" size={520} strength={0.7} opacity={f >= 180 ? 1 : 0} />
      <Scrim side="bottom" size={360} strength={0.6} opacity={f >= 180 ? 1 : 0} />

      <Page x={1160} y={60} w={700} size={30} at={-8} exit={174} />
      <Terminal x={160} y={200} w={1600} h={600} title="~/api — agent" size={40} lines={[...PROMPT(-10), ...SEARCH(70)]} at={-10} out={178} />
      <Headline at={110} out={176} text="Search reads." size={120} x={170} y={830} w={1600} align="left" />

      <Headline at={186} out={246} text="So it asks an expert’s soul." size={92} x={120} y={150} w={1100} align="left" />
      <Terminal x={120} y={760} w={1200} h={140} title="~/api — agent" size={30} lines={ASK(190)} at={186} out={246} />

      <AnswerCard2 x={120} y={140} w={1300} size={42} at={256} out={416} soul="Root Cause" paras={ANSWER_LONG} wps={9.5} credit={CREDIT} />

      <Headline at={426} out={476} text="Souls answer." size={140} x={120} y={150} w={1200} align="left" color={D.green} />

      <Headline at={486} out={556} text="Use web search for facts." size={96} x={120} y={170} w={1500} align="left" />
      <Headline at={498} out={556} text="Use a soul for judgement." size={96} x={120} y={290} w={1500} align="left" color={D.amber} />

      <Headline at={564} out={596} text="5¢ an answer." size={130} x={120} y={170} w={1200} align="left" />

      <EndCard at={606} l1="Search reads." l2="Souls answer." l2color={D.green} url="sellyoursoul.dev" small="The first $1 is on the house: 20 questions." fmt="h" />

      <Finish2 grain={0.08} vignette={0.45} />

      <Bed src="m3-30.mp3" trim={1} volume={0.42} />
      <Bed src="room.mp3" volume={0.1} loop fadeOut={20} />
      <Sfx2 src="buzz.mp3" at={0} volume={0.1} dur={12} />
      <Sfx2 src="keys.mp3" at={4} volume={0.18} dur={16} trim={14} />
      {[70, 78, 86, 96].map((a, i) => (
        <Sfx2 key={a} src="tick.mp3" at={a} volume={0.26} rate={0.9 + i * 0.06} />
      ))}
      <Sfx2 src="boom.mp3" at={110} volume={0.3} rate={1.15} />
      <Sfx2 src="whoosh.mp3" at={178} volume={0.24} />
      <Sfx2 src="tick.mp3" at={190} volume={0.32} />
      <Sfx2 src="whoosh.mp3" at={248} volume={0.18} rate={1.2} />
      <Sfx2 src="boom.mp3" at={424} volume={0.36} />
      <Sfx2 src="whoosh.mp3" at={480} volume={0.18} />
      <Sfx2 src="tick.mp3" at={498} volume={0.24} />
      <Sfx2 src="boom.mp3" at={562} volume={0.28} rate={1.1} />
      <Sfx2 src="boom.mp3" at={604} volume={0.38} rate={0.9} />
    </AbsoluteFill>
  );
};

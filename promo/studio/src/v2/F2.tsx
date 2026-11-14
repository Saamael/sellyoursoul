import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { Bed, Clip, D, EndCard, Finish2, Headline, Scrim, Seg, Sfx2, Small, TLine, Terminal, ensureFontsV2 } from "./ui";

ensureFontsV2();

// Film 2 v2, "Skeletons" (why trust). Old agent sessions are full of clients and keys;
// your own agent swaps them for placeholders, on your machine, before anything leaves.
export const F2V2_V = 336;
export const F2V2_H = 720;

const dim = (t: string): Seg => ({ t, c: D.faint });
const txt = (t: string): Seg => ({ t, c: D.text });
const amb = (t: string): Seg => ({ t, c: D.amber });
const g = (t: string): Seg => ({ t, c: D.green });
const secret = (t: string, at: number, to: string): Seg => ({ t, c: D.red, bg: "rgba(255,107,87,.16)", swap: { at, to } });

/** The old session log: secrets highlighted, then redacted at s1, s2, s3. */
const LOG = (at: number, s1: number, s2: number, s3: number, kept: number): TLine[] => [
  { at, segs: [dim("user  "), txt("invoice for "), secret("M. Pellworth", s1, "[client]"), txt(" is late")] },
  { at, segs: [dim("user  "), txt("send it to "), secret("m@pellworth.example", s2, "[email]")] },
  { at, segs: [dim("user  "), secret("STRIPE_KEY=sk_live_51H••••••", s3, "[removed]")] },
  { at, segs: [dim("asst  "), txt("Batch the writes. Postgres chokes")] },
  { at, segs: [dim("      "), txt("on 10k single inserts.")] },
  { at: kept, segs: [dim("      "), g("✓ know-how kept, secrets out")] },
];

// ================================================================ 9:16

export const F2V2V: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: D.bg, overflow: "hidden" }}>
      <Clip name="S1-v" from={0} dur={124} zoom={[1.0, 1.06]} dim={0.62} />
      <Clip name="S2-v" from={122} dur={58} trim={10} rate={0.9} zoom={[1.02, 1.07]} />
      <Clip name="S4-v" from={178} dur={86} rate={0.66} zoom={[1.0, 1.04]} />
      <Clip name="S4-v" from={262} dur={64} trim={56} rate={0.8} zoom={[1.03, 1.07]} dim={0.55} />
      <Clip name="S1-v" from={324} dur={12} zoom={[1.0, 1.0]} dim={0.62} />

      <Scrim side="top" size={760} strength={0.72} />
      <Scrim side="bottom" size={600} strength={0.6} />

      {/* the hook: an old session log, secrets in red */}
      <Headline at={-12} out={44} text="Your chat history has skeletons." size={90} x={60} y={250} w={960} accent={{ words: [4], color: D.coral }} />
      <Terminal x={50} y={680} w={980} h={360} title="~/.claude/projects/acme-api/0412.jsonl" size={31} lines={LOG(-10, 54, 68, 82, 98)} at={-10} out={120} />
      <Headline at={50} out={118} text="Sell your know-how. Not your clients." size={86} x={60} y={250} w={960} accent={{ words: [3, 4, 5], color: D.coral }} />

      <Headline at={128} out={174} text="Done by your own agent, on your machine." size={84} x={60} y={250} w={960} />

      <Headline at={184} out={220} text="Nobody can download your soul." size={92} x={60} y={250} w={960} />
      <Headline at={224} out={256} text="Agents get answers, one at a time." size={88} x={60} y={250} w={960} />
      <Terminal x={50} y={1240} w={980} h={150} title="buyer agent" size={32} lines={[{ at: 230, segs: [amb("ask_soul "), txt("→ 1 answer · 5¢")] }]} at={226} out={258} />

      {f < 322 && <EndCard at={266} l1="Sell your soul." l2="Keep your secrets." l2color={D.amber} url="sellyoursoul.dev" small="Read the prompt before you paste it." fmt="v" />}

      {/* loop seam: the hook comes back */}
      {f >= 324 && (
        <>
          <Headline at={324} text="Your chat history has skeletons." size={90} x={60} y={250} w={960} accent={{ words: [4], color: D.coral }} />
          <Terminal x={50} y={680} w={980} h={360} title="~/.claude/projects/acme-api/0412.jsonl" size={31} lines={LOG(324, 99999, 99999, 99999, 99999)} at={324} />
        </>
      )}

      <Finish2 grain={0.09} vignette={0.5} />

      <Bed src="m2-15.mp3" trim={1} volume={0.42} />
      <Bed src="room.mp3" volume={0.12} loop fadeOut={6} />
      <Sfx2 src="tick.mp3" at={2} volume={0.2} />
      {[54, 68, 82].map((a) => (
        <React.Fragment key={a}>
          <Sfx2 src="tick.mp3" at={a} volume={0.34} rate={0.9} />
          <Sfx2 src="keys.mp3" at={a + 4} volume={0.2} dur={8} trim={14} />
        </React.Fragment>
      ))}
      <Sfx2 src="tick.mp3" at={98} volume={0.3} rate={1.2} />
      <Sfx2 src="whoosh.mp3" at={118} volume={0.22} />
      <Sfx2 src="whoosh.mp3" at={176} volume={0.22} rate={0.9} />
      <Sfx2 src="jar.mp3" at={186} volume={0.4} />
      <Sfx2 src="tick.mp3" at={230} volume={0.3} />
      <Sfx2 src="boom.mp3" at={264} volume={0.4} />
    </AbsoluteFill>
  );
};

// ================================================================ 16:9

export const F2V2H: React.FC = () => {
  const f = useCurrentFrame();
  const ASK: TLine[] = [
    { at: 60, segs: [amb("$ "), txt("paste the seller prompt")], type: 2 },
    { at: 76, segs: [dim("agent › "), txt("read ~/.claude/projects, ~/.codex/sessions, notes/? "), amb("(y/n)")] },
    { at: 96, segs: [amb("> "), txt("y")] },
    { at: 104, segs: [dim("agent › "), txt("reading 214 sessions, 37 notes…")] },
  ];
  const CONSENT: TLine[] = [
    { at: 268, segs: [dim("agent › "), txt("soul draft ready. review it before upload.")] },
    { at: 280, segs: [dim("agent › "), { t: "Upload this soul? Say yes to send it.", c: D.amber }] },
    { at: 300, segs: [amb("> "), txt("yes")], type: 1 },
    { at: 312, segs: [dim("agent › "), g("uploaded.")] },
  ];
  const KEY: TLine[] = [
    { at: 448, segs: [dim("agent › "), txt("saved "), { t: "soul.key", c: D.amber }] },
    { at: 460, segs: [dim("agent › "), txt("keep it out of chats and logs.")] },
  ];
  return (
    <AbsoluteFill style={{ background: D.bg, overflow: "hidden" }}>
      <Clip name="S1-h" from={0} dur={150} rate={0.82} zoom={[1.0, 1.06]} dim={0.6} />
      <Clip name="S2-h" from={150} dur={112} rate={0.9} zoom={[1.0, 1.05]} dim={0.5} />
      <Clip name="S2-h" from={262} dur={88} trim={60} rate={0.7} zoom={[1.04, 1.08]} dim={0.45} />
      <Clip name="S4-h" from={350} dur={90} rate={0.75} zoom={[1.0, 1.04]} />
      <Clip name="S4-h" from={440} dur={80} trim={60} rate={0.75} zoom={[1.04, 1.08]} dim={0.45} />
      <Clip name="S1-h" from={520} dur={80} trim={40} rate={0.95} zoom={[1.04, 1.08]} />
      <Clip name="S4-h" from={600} dur={120} rate={0.6} zoom={[1.02, 1.07]} dim={0.55} />

      <Scrim side="top" size={520} strength={0.7} />
      <Scrim side="bottom" size={360} strength={0.6} />

      {/* hook */}
      <Headline at={-12} out={50} text="Your chat history has skeletons." size={96} x={120} y={150} w={820} align="left" accent={{ words: [4], color: D.coral }} />
      <Terminal x={980} y={250} w={860} h={420} title="~/.claude/projects/acme-api/0412.jsonl" size={27} lines={LOG(-10, 99999, 99999, 99999, 99999)} at={-10} out={50} />

      {/* the prompt asks first */}
      <Headline at={60} out={146} text="The prompt tells your agent to ask before it reads anything." size={68} x={120} y={150} w={820} align="left" />
      <Terminal x={880} y={280} w={980} h={330} title="~ — agent" size={24} lines={ASK} at={58} out={146} />

      {/* the unpick */}
      <Headline at={154} out={258} text="Sell your know-how. Not your clients." size={90} x={120} y={150} w={820} align="left" accent={{ words: [3, 4, 5], color: D.coral }} />
      <Terminal x={980} y={250} w={860} h={420} title="~/.claude/projects/acme-api/0412.jsonl" size={27} lines={LOG(150, 176, 192, 208, 224)} at={150} out={258} />
      <Small at={206} out={258} text="Done by your own agent, on your machine." size={38} x={124} y={490} w={800} align="left" color={D.text} />

      {/* the upload yes, credited to the prompt */}
      <Headline at={270} out={346} text="That question is in the prompt." size={90} x={120} y={150} w={820} align="left" />
      <Small at={304} out={346} text="Read it before you paste it." size={40} x={124} y={390} w={800} align="left" color={D.text} />
      <Terminal x={940} y={300} w={900} h={300} title="~ — agent" size={26} lines={CONSENT} at={264} out={346} />

      <Headline at={356} out={396} text="Nobody can download your soul." size={92} x={120} y={150} w={900} align="left" />
      <Headline at={400} out={436} text="The house checks again on upload." size={88} x={120} y={150} w={900} align="left" />

      <Headline at={450} out={516} text="Your soul key is the only way back in." size={88} x={120} y={150} w={900} align="left" />
      <Terminal x={1000} y={560} w={820} h={220} title="~ — agent" size={27} lines={KEY} at={444} out={516} />

      <Headline at={526} out={596} text="Agents get answers, one at a time." size={92} x={120} y={150} w={900} align="left" />
      <Terminal
        x={1000}
        y={560}
        w={820}
        h={240}
        title="buyer agent"
        size={28}
        lines={[
          { at: 536, segs: [amb("ask_soul "), txt("→ 1 answer · 5¢")] },
          { at: 556, segs: [amb("ask_soul "), txt("→ 1 answer · 5¢")] },
        ]}
        at={530}
        out={596}
      />

      <EndCard at={606} l1="Sell your soul." l2="Keep your secrets." l2color={D.amber} url="sellyoursoul.dev" small="Read the prompt before you paste it." fmt="h" />

      <Finish2 grain={0.08} vignette={0.45} />

      <Bed src="m2-30.mp3" trim={1} volume={0.4} />
      <Bed src="room.mp3" volume={0.12} loop fadeOut={20} />
      <Sfx2 src="keys.mp3" at={58} volume={0.2} dur={24} />
      <Sfx2 src="tick.mp3" at={76} volume={0.26} />
      <Sfx2 src="keys.mp3" at={94} volume={0.2} dur={6} trim={40} />
      <Sfx2 src="tick.mp3" at={104} volume={0.26} rate={1.05} />
      <Sfx2 src="whoosh.mp3" at={148} volume={0.22} />
      {[176, 192, 208].map((a) => (
        <React.Fragment key={a}>
          <Sfx2 src="tick.mp3" at={a} volume={0.34} rate={0.9} />
          <Sfx2 src="keys.mp3" at={a + 4} volume={0.2} dur={8} trim={14} />
        </React.Fragment>
      ))}
      <Sfx2 src="tick.mp3" at={224} volume={0.3} rate={1.2} />
      <Sfx2 src="whoosh.mp3" at={260} volume={0.2} />
      <Sfx2 src="tick.mp3" at={280} volume={0.3} />
      <Sfx2 src="keys.mp3" at={298} volume={0.22} dur={10} trim={40} />
      <Sfx2 src="tick.mp3" at={312} volume={0.3} rate={1.2} />
      <Sfx2 src="whoosh.mp3" at={348} volume={0.22} rate={0.9} />
      <Sfx2 src="jar.mp3" at={358} volume={0.4} />
      <Sfx2 src="tick.mp3" at={448} volume={0.3} />
      <Sfx2 src="tick.mp3" at={536} volume={0.28} />
      <Sfx2 src="tick.mp3" at={556} volume={0.28} rate={1.1} />
      <Sfx2 src="boom.mp3" at={604} volume={0.4} />
    </AbsoluteFill>
  );
};

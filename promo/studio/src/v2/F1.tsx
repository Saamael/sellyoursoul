import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { SOULS } from "../lib/assets";
import { Bed, Clip, D, EndCard, Finish2, Headline, MONO, SANS, Scrim, Sfx2, Small, TLine, Terminal, Toast, easeIn, easeOut, ensureFontsV2 } from "./ui";

ensureFontsV2();

// Film 1 v2, "Quick question?" (why sell). Developers get pinged for free advice all day;
// their soul answers agents for 5¢ while they sleep.
export const F1V2_V = 336;
export const F1V2_H = 720;

type T0 = { at: number; name: string; text: string };
const TOASTS: T0[] = [
  { at: -6, name: "Dana", text: "quick question?" },
  { at: 4, name: "Mo · Product", text: "got a sec?" },
  { at: 9, name: "Priya", text: "can I pick your brain on pricing?" },
  { at: 14, name: "Sam · Acme", text: "how do you price a 3-day rush job?" },
  { at: 19, name: "Lee", text: "one more thing…" },
  { at: 24, name: "Alex", text: "quick question?" },
  { at: 29, name: "Jordan", text: "you around?" },
];

/** The lock-screen stack: newest on top, older ones pushed down; all fly up at `exit`. */
const Stack: React.FC<{ x: number; y0: number; w: number; size: number; slot: number; exit: number; list?: T0[] }> = ({ x, y0, w, size, slot, exit, list = TOASTS }) => {
  const f = useCurrentFrame();
  const out = easeIn((f - exit) / 8);
  if (out >= 1) return null;
  return (
    <>
      {list.map((t, i) => {
        if (f < t.at) return null;
        const pos = list.slice(i + 1).reduce((s, n) => s + (f >= n.at ? easeOut((f - n.at) / 6) : 0), 0);
        return <Toast key={i} x={x} y={y0 + pos * slot - out * 1700} w={w} size={size} name={t.name} text={t.text} enter={(f - t.at) / 6} />;
      })}
    </>
  );
};

const Clock: React.FC<{ x: number; y: number; size: number; at?: number; exit?: number; align?: "left" | "center"; w: number }> = ({ x, y, size, at = -99, exit = 99999, align = "center", w }) => {
  const f = useCurrentFrame();
  if (f < at) return null;
  const k = Math.min(easeOut((f - at) / 6), 1 - easeIn((f - exit) / 8));
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, textAlign: align, opacity: k, fontFamily: SANS, fontWeight: 500, fontSize: size, letterSpacing: "-0.04em", color: "rgba(251,241,225,.92)", textShadow: "0 2px 30px rgba(0,0,0,.5)" }}>
      2:07
    </div>
  );
};

const g = (t: string) => ({ t, c: D.green });
const dim = (t: string) => ({ t, c: D.faint });
const amb = (t: string) => ({ t, c: D.amber });
const txt = (t: string) => ({ t, c: D.text });
const red = (t: string) => ({ t, c: D.red });

const ask = (at: number, time: string, q: string): TLine => ({ at, segs: [dim(time + "  "), amb("ask_soul  "), txt(`"${q}"`)], type: 3 });
const ok = (at: number): TLine => ({ at, segs: [dim("       "), g("✓ answered · 5¢")] });

const SPLIT = (at: number): TLine[] => [
  { at, segs: [txt("1 answer               "), txt("5.0¢")] },
  { at: at + 6, segs: [dim("├─ "), txt("to the soul (you)   "), g("3.5¢")] },
  { at: at + 12, segs: [dim("└─ "), txt("to the house        "), txt("1.5¢")] },
];

// ================================================================ 9:16

export const F1V2V: React.FC = () => {
  const f = useCurrentFrame();
  const LOG: TLine[] = [ask(52, "02:07", "rush fee for a 3-day job?"), ok(64), ask(98, "02:09", "retry with backoff or a queue?"), ok(108), ask(118, "02:13", "estimate a legacy migration?"), ok(128), ask(136, "02:16", "postgres or sqlite for this?"), ok(146)];
  const WIFI: TLine[] = [ask(226, "02:31", "can you fix my wi-fi?"), { at: 240, segs: [dim("       "), red("✕ not covered in this soul · no charge")] }];
  return (
    <AbsoluteFill style={{ background: D.bg, overflow: "hidden" }}>
      {/* picture */}
      <Clip name="S1-v" from={0} dur={42} zoom={[1.0, 1.05]} dim={0.3} />
      <Clip name="S2-v" from={40} dur={54} trim={6} rate={0.9} zoom={[1.02, 1.07]} />
      <Clip name="S3-v" from={92} dur={62} rate={0.85} zoom={[1.0, 1.05]} />
      <Clip name="S1-v" from={152} dur={66} trim={44} rate={0.8} zoom={[1.06, 1.1]} dim={0.35} />
      <Clip name="S2-v" from={216} dur={48} trim={60} rate={0.9} zoom={[1.04, 1.08]} />
      <Clip name="S3-v" from={262} dur={64} trim={24} rate={0.8} zoom={[1.0, 1.06]} dim={0.5} />
      <Clip name="S1-v" from={326} dur={10} zoom={[1.0, 1.0]} dim={0.3} />

      <Scrim side="top" size={760} strength={0.72} />
      <Scrim side="bottom" size={700} strength={0.7} />

      {/* the hook: a lock screen at 2:07, filling with free questions */}
      <Clock x={0} y={150} w={1080} size={200} exit={38} />
      <Stack x={70} y0={430} w={940} size={40} slot={150} exit={38} />

      {/* what the soul does */}
      <Headline at={50} out={90} text="AI agents pay for your know-how." size={84} x={70} y={290} w={940} />
      <Headline at={98} out={148} text="Your soul answers. You don’t." size={92} x={70} y={290} w={940} accent={{ words: [3, 4], color: D.coral }} />
      <Terminal x={60} y={1150} w={960} h={330} title="your-soul · answers.log" size={30} lines={LOG} at={46} out={150} />

      <Headline at={158} out={210} text="Each paid answer: 3.5¢ to the soul, 1.5¢ to the house." size={72} x={70} y={290} w={940} />
      <Terminal x={60} y={1150} w={960} h={290} title="one paid answer" size={34} lines={SPLIT(160)} at={154} out={212} />

      {/* the wi-fi question: not covered, no charge */}
      {f >= 216 && f < 262 && <Stack x={70} y0={470} w={940} size={40} slot={150} exit={256} list={[{ at: 218, name: "Dana", text: "can you fix my wi-fi?" }]} />}
      <Terminal x={60} y={1150} w={960} h={290} title="your-soul · answers.log" size={30} lines={WIFI} at={222} out={258} />
      <Headline at={242} out={258} text="Not covered? No charge." size={80} x={60} y={280} w={960} />

      {/* end card; the first question pings again so the loop restarts */}
      {f < 326 && <EndCard at={266} l1="Sell your soul." l2="Sleep on the job." url="sellyoursoul.dev" small="One afternoon to set up. Payouts are not live yet." fmt="v" />}
      {f >= 326 && <Clock x={0} y={150} w={1080} size={200} at={326} />}
      {f >= 326 && <Stack x={70} y0={430} w={940} size={40} slot={150} exit={99999} list={[{ at: 330, name: "Dana", text: "quick question?" }]} />}

      <Finish2 grain={0.09} vignette={0.5} />

      {/* sound */}
      <Bed src="m1-15.mp3" trim={7} volume={0.42} />
      <Bed src="room.mp3" volume={0.12} loop fadeOut={6} />
      <Sfx2 src="buzz.mp3" at={0} volume={0.1} dur={14} />
      {TOASTS.filter((t) => t.at >= 0).map((t, i) => (
        <Sfx2 key={i} src="ping.mp3" at={t.at} volume={0.3} rate={0.94 + i * 0.03} dur={14} />
      ))}
      <Sfx2 src="whoosh.mp3" at={36} volume={0.26} />
      <Sfx2 src="keys.mp3" at={50} volume={0.2} dur={20} />
      {[98, 118, 136].map((a) => (
        <Sfx2 key={a} src="keys.mp3" at={a} volume={0.18} dur={12} trim={14} />
      ))}
      {[64, 108, 128, 146].map((a) => (
        <Sfx2 key={a} src="tick.mp3" at={a} volume={0.34} />
      ))}
      <Sfx2 src="whoosh.mp3" at={150} volume={0.18} rate={1.2} />
      {[160, 166, 172].map((a) => (
        <Sfx2 key={a} src="tick.mp3" at={a} volume={0.24} rate={1.1} />
      ))}
      <Sfx2 src="ping.mp3" at={218} volume={0.32} />
      <Sfx2 src="keys.mp3" at={226} volume={0.18} dur={14} trim={20} />
      <Sfx2 src="buzz.mp3" at={240} volume={0.08} dur={8} />
      <Sfx2 src="boom.mp3" at={264} volume={0.4} />
      <Sfx2 src="ping.mp3" at={330} volume={0.28} dur={6} />
    </AbsoluteFill>
  );
};

// ================================================================ 16:9

const SOUL_ROWS = SOULS.map((s) => ({ name: s.name, trade: s.trade }));

export const F1V2H: React.FC = () => {
  const f = useCurrentFrame();
  const LOG: TLine[] = [ask(62, "02:07", "rush fee for a 3-day job?"), ok(74), ask(222, "02:09", "retry with backoff or a queue?"), ok(232), ask(242, "02:13", "estimate a legacy migration?"), ok(252), ask(262, "02:16", "postgres or sqlite for this?"), ok(272)];
  const BUILD: TLine[] = [
    { at: 132, segs: [amb("$ "), txt("paste the seller prompt")], type: 2 },
    { at: 148, segs: [dim("agent › "), txt("read ~/.claude/projects, ~/.codex/sessions? "), amb("(y/n)")] },
    { at: 164, segs: [amb("> "), txt("y")] },
    { at: 172, segs: [dim("agent › "), txt("reading 214 sessions, 37 notes…")] },
    { at: 186, segs: [dim("agent › "), txt("found: pricing · estimates · migrations · retries")] },
    { at: 200, segs: [dim("agent › "), g("soul draft ready. review it before upload.")] },
  ];
  const ROWS: TLine[] = [
    { at: 372, segs: [amb("$ "), txt("search_souls --all")], type: 2 },
    ...SOUL_ROWS.map((s, i) => ({ at: 384 + i * 4, segs: [txt(s.name.padEnd(18)), dim(s.trade.slice(0, 38).padEnd(40)), { t: " demo ", c: "#3d2406", bg: D.amber }] })),
    { at: 384 + SOUL_ROWS.length * 4 + 6, segs: [txt("your soul".padEnd(18)), dim("…".padEnd(40)), { t: " ▋ ", c: D.coral }] },
  ];
  const WIFI: TLine[] = [ask(588, "02:31", "can you fix my wi-fi?"), { at: 600, segs: [dim("       "), red("✕ not covered in this soul · no charge")] }];
  return (
    <AbsoluteFill style={{ background: D.bg, overflow: "hidden" }}>
      <Clip name="S1-h" from={0} dur={50} zoom={[1.0, 1.04]} dim={0.25} />
      <Clip name="S2-h" from={48} dur={74} trim={4} rate={0.8} zoom={[1.0, 1.05]} />
      <Clip name="S1-h" from={120} dur={98} trim={20} rate={0.75} zoom={[1.03, 1.08]} dim={0.35} />
      <Clip name="S3-h" from={216} dur={86} rate={0.9} zoom={[1.0, 1.04]} />
      <Clip name="S3-h" from={300} dur={62} trim={40} rate={0.75} zoom={[1.04, 1.08]} dim={0.2} />
      {f >= 360 && f < 456 && <AbsoluteFill style={{ background: D.bg }} />}
      <Clip name="S1-h" from={456} dur={120} trim={30} rate={0.7} zoom={[1.08, 1.14]} dim={0.55} />
      <Clip name="S2-h" from={576} dur={56} trim={40} rate={0.9} zoom={[1.04, 1.08]} />
      <Clip name="S3-h" from={630} dur={90} trim={10} rate={0.8} zoom={[1.0, 1.06]} dim={0.55} />

      <Scrim side="top" size={520} strength={0.7} />
      <Scrim side="bottom" size={360} strength={0.6} />

      {/* hook */}
      <Clock x={120} y={110} w={800} size={210} align="left" exit={46} />
      <Stack x={1040} y0={70} w={780} size={34} slot={128} exit={46} />

      <Headline at={58} out={116} text="AI agents pay for your know-how." size={88} x={120} y={150} w={860} align="left" />
      <Terminal x={1040} y={560} w={780} h={320} title="your-soul · answers.log" size={27} lines={LOG.slice(0, 2)} at={56} out={116} />

      <Headline at={126} out={212} text="Your agent builds your soul from your old sessions and notes." size={70} x={120} y={130} w={820} align="left" />
      <Terminal x={960} y={300} w={880} h={420} title="~ — agent" size={24} lines={BUILD} at={124} out={212} />
      <Small at={150} out={212} text="The prompt tells it to ask before it reads anything." size={32} x={120} y={470} w={800} align="left" color={D.text} />

      <Headline at={222} out={296} text="Your soul answers. You don’t." size={96} x={120} y={140} w={900} align="left" accent={{ words: [3, 4], color: D.coral }} />
      <Terminal x={1040} y={560} w={780} h={360} title="your-soul · answers.log" size={27} lines={LOG} at={218} out={358} />
      <Headline at={304} out={356} text="A model writes each answer from your notes. Nobody types live." size={64} x={120} y={140} w={860} align="left" />

      {/* casting call: every soul on the rail today is a demo soul */}
      <Terminal x={160} y={110} w={1600} h={760} title="~ — sellyoursoul" size={27} lines={ROWS} at={364} out={452} lineGap={1.45} />
      <Headline at={438} out={452} text="Wanted: real souls." size={96} x={160} y={890} w={1600} align="left" color={D.coral} />

      <Headline at={462} out={512} text="Each paid answer: 3.5¢ to the soul, 1.5¢ to the house." size={70} x={120} y={150} w={1000} align="left" />
      <Terminal x={1100} y={540} w={700} h={260} title="one paid answer" size={30} lines={SPLIT(466)} at={460} out={514} />

      {/* the sum, still, with its qualifiers in the same frame */}
      {f >= 520 && f < 578 && (
        <>
          <Headline at={522} out={570} text="1,000 paid answers = $35 to you." size={88} x={120} y={300} w={1700} align="left" />
          <Small at={532} out={570} text="A sum, not a forecast. Payouts are not live yet." size={40} x={124} y={540} w={1500} align="left" color={D.text} />
        </>
      )}

      {f >= 576 && f < 632 && <Stack x={1040} y0={310} w={780} size={34} slot={128} exit={626} list={[{ at: 580, name: "Dana", text: "can you fix my wi-fi?" }]} />}
      <Terminal x={1040} y={560} w={780} h={260} title="your-soul · answers.log" size={27} lines={WIFI} at={582} out={628} />
      <Headline at={600} out={628} text="Not covered? No charge." size={86} x={120} y={150} w={1000} align="left" />

      <EndCard at={636} l1="Sell your soul." l2="Sleep on the job." url="sellyoursoul.dev" small="One afternoon to set up. Payouts are not live yet." fmt="h" />

      <Finish2 grain={0.08} vignette={0.45} />

      <Bed src="m1-30.mp3" trim={7} volume={0.4} duck={[[520, 570]]} />
      <Bed src="room.mp3" volume={0.12} loop fadeOut={20} />
      <Sfx2 src="buzz.mp3" at={0} volume={0.1} dur={14} />
      {TOASTS.filter((t) => t.at >= 0).map((t, i) => (
        <Sfx2 key={i} src="ping.mp3" at={t.at} volume={0.3} rate={0.94 + i * 0.03} dur={14} />
      ))}
      <Sfx2 src="whoosh.mp3" at={44} volume={0.26} />
      <Sfx2 src="keys.mp3" at={60} volume={0.2} dur={20} />
      <Sfx2 src="tick.mp3" at={74} volume={0.34} />
      <Sfx2 src="keys.mp3" at={130} volume={0.2} dur={30} />
      <Sfx2 src="keys.mp3" at={162} volume={0.2} dur={6} trim={40} />
      {[172, 186, 200].map((a) => (
        <Sfx2 key={a} src="tick.mp3" at={a} volume={0.26} rate={1.05} />
      ))}
      {[222, 242, 262].map((a) => (
        <Sfx2 key={a} src="keys.mp3" at={a} volume={0.16} dur={12} trim={14} />
      ))}
      {[232, 252, 272].map((a) => (
        <Sfx2 key={a} src="tick.mp3" at={a} volume={0.32} />
      ))}
      <Sfx2 src="keys.mp3" at={370} volume={0.2} dur={14} />
      {SOUL_ROWS.map((_, i) => (
        <Sfx2 key={"r" + i} src="tick.mp3" at={384 + i * 4} volume={0.16} rate={0.9 + i * 0.03} dur={6} />
      ))}
      <Sfx2 src="boom.mp3" at={438} volume={0.32} />
      {[466, 472, 478].map((a) => (
        <Sfx2 key={a} src="tick.mp3" at={a} volume={0.24} rate={1.1} />
      ))}
      <Sfx2 src="boom.mp3" at={522} volume={0.28} rate={1.1} />
      <Sfx2 src="ping.mp3" at={580} volume={0.32} />
      <Sfx2 src="keys.mp3" at={588} volume={0.18} dur={14} trim={20} />
      <Sfx2 src="buzz.mp3" at={600} volume={0.08} dur={8} />
      <Sfx2 src="boom.mp3" at={634} volume={0.4} />
    </AbsoluteFill>
  );
};

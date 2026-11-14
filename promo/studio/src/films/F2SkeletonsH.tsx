import React from "react";
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { Puppet } from "../components/Puppet";
import { animFrame, cut } from "../lib/assets";
import { ensureFonts } from "../lib/fonts";
import { C, FONT_BODY, FONT_MONO } from "../lib/tokens";
import { JarShot, PAGE, PageContent } from "./F2Skeletons";
import { Backdrop, Curtain, FeltHead, FeltTag, Finish, Hung, Music, Sfx, Surtitle, TagText, curtainAmount } from "./kit";

ensureFonts();

// Film 2, "Skeletons", 16:9 cut: 30 s at 24 fps. The wardrobe in the right third, plus four beats:
// the folders (the prompt asks before it reads), the upload question in the prompt's own words,
// the house's lantern check, and the soul key. The unpick and the jar re-use the 9:16 scenes,
// re-timed (their frame numbers below are the 9:16 film's).
export const F2_H_FRAMES = 720;
const W = 1920;
const FLOOR_Y = 780;

const T = {
  hlExit: 36,
  folders: [42, 52, 62],
  foldersExit: 104,
  page: 120,
  pageExit: 212,
  ask: 216,
  yes: 236,
  askExit: 288,
  jar: 300,
  ghost: 330,
  sweep: [350, 400] as const,
  ghostExit: 410,
  hook: 420,
  back: 502,
  key: 510,
  keyExit: 572,
  curtain: 576,
  wave: 580,
  e1: 590,
  e2: 602,
  e3: 614,
  small: 624,
};
// 9:16 frame to show at a 16:9 frame
const pageF = (f: number) => (f < 126 ? 42 : 42 + (f - 126));
const jarF = (f: number) => (f < 326 ? 126 + (f - T.jar) : f < T.hook ? 152 : 152 + (f - T.hook));

// the wardrobe: right third, standing on the floor
const WD = { x: 1450, feet: 990, w: 540 };
const WD_H = (WD.w * 1044) / 799;
function wardrobeFrame(frame: number): { clip: "skeleton-closet" | "skeleton-closet-exit"; n: number } {
  if (frame < 8) return { clip: "skeleton-closet", n: 9 + frame };
  if (frame < 12) return { clip: "skeleton-closet", n: frame < 10 ? 17 : 19 };
  if (frame < 20) return { clip: "skeleton-closet", n: 33 + (frame - 12) };
  if (frame < T.wave) return { clip: "skeleton-closet", n: Math.min(48, 41 + Math.floor((frame - 20) / 2)) };
  return { clip: "skeleton-closet-exit", n: Math.min(48, 9 + Math.floor((frame - T.wave) / 2)) };
}
const Wardrobe: React.FC<{ frame: number }> = ({ frame }) => {
  const { clip, n } = wardrobeFrame(frame);
  const top = WD.feet - 0.952 * WD_H;
  return (
    <>
      <div style={{ position: "absolute", left: WD.x - WD.w * 0.4, top: WD.feet - 18, width: WD.w * 0.8, height: 40, borderRadius: "50%", background: "radial-gradient(closest-side, rgba(60,32,30,.5), rgba(60,32,30,0))", filter: "blur(5px)" }} />
      <Img src={animFrame(clip, n)} style={{ position: "absolute", left: WD.x - WD.w / 2, top, width: WD.w, height: WD_H }} />
    </>
  );
};

const FOLDERS = [
  { label: "~/.claude/projects", tone: C.amber, x: 110, y: 330 },
  { label: "~/.codex/sessions", tone: C.mint, x: 470, y: 290 },
  { label: "notes/", tone: C.coral, x: 830, y: 330 },
];
const Folder: React.FC<{ label: string; tone: string }> = ({ label, tone }) => {
  const felt = { backgroundImage: `url(${staticFile("tex/felt-1.png")})`, backgroundSize: "800px", mixBlendMode: "soft-light" as const, opacity: 0.85 };
  return (
    <div style={{ position: "relative", width: 330, height: 240 }}>
      <div style={{ position: "absolute", left: 100, top: 0, width: 130, height: 52, borderRadius: "14px 18px 0 0", background: tone }}>
        <div style={{ position: "absolute", inset: 0, borderRadius: "inherit", ...felt }} />
      </div>
      <div style={{ position: "absolute", left: 0, top: 38, width: 330, height: 202, borderRadius: "16px 22px 14px 18px", background: tone, boxShadow: "0 6px 0 rgba(0,0,0,.18), 0 20px 30px rgba(80,50,40,.35)" }}>
        <div style={{ position: "absolute", inset: 0, borderRadius: "inherit", ...felt }} />
        <div style={{ position: "absolute", inset: 9, borderRadius: "11px 15px 9px 12px", border: "2.5px dashed rgba(42,27,61,.3)" }} />
        <div style={{ position: "absolute", left: 22, right: 22, top: 66, height: 70, borderRadius: "10px 13px 9px 12px", background: C.cream, boxShadow: "0 4px 0 #cdb38c", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONT_MONO, fontWeight: 700, fontSize: label.length > 12 ? 27 : 34, color: C.night }}>
          {label}
        </div>
      </div>
    </div>
  );
};

/** The house's lantern sweeps the sealed jar. */
const LanternSweep: React.FC<{ frame: number; from: { x: number; y: number }; to: { x: number; y: number } }> = ({ frame, from, to }) => {
  const [a, b] = T.sweep;
  if (frame < a - 4 || frame > b + 6) return null;
  const k = Math.max(0, Math.min(1, (frame - a) / (b - a)));
  const base = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
  const ang = base - 22 + 44 * k; // sweeps across the jar
  const fade = frame < a ? (frame - (a - 4)) / 4 : frame > b ? 1 - (frame - b) / 6 : 1;
  const onJar = Math.max(0, 1 - Math.abs(ang - base) / 14) * fade;
  const len = Math.hypot(to.x - from.x, to.y - from.y) + 220;
  return (
    <>
      <div style={{ position: "absolute", left: from.x, top: from.y - len * 0.22, width: len, height: len * 0.44, transformOrigin: `0px ${len * 0.22}px`, transform: `rotate(${ang}deg)`, clipPath: "polygon(0 46%, 100% 0, 100% 100%, 0 54%)", background: `linear-gradient(90deg, rgba(255,214,140,${0.55 * fade}), rgba(255,214,140,${0.12 * fade}) 85%, rgba(255,214,140,0))`, mixBlendMode: "screen", filter: "blur(6px)" }} />
      <div style={{ position: "absolute", left: to.x - 260, top: to.y - 300, width: 520, height: 600, borderRadius: "50%", background: `radial-gradient(closest-side, rgba(255,226,170,${0.5 * onJar}), rgba(255,226,170,0))`, mixBlendMode: "screen" }} />
    </>
  );
};

export const F2SkeletonsH: React.FC = () => {
  const frame = useCurrentFrame();
  const jarShot = frame >= T.jar && frame < T.back;
  const ck = curtainAmount(frame, T.curtain);
  const dimK = interpolate(frame, [T.curtain, T.curtain + 10], [0, 0.86], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const page = cut("prop-blank-page");
  const pageS = 0.7;
  const pw = PAGE.w * pageS;
  const ph = ((PAGE.w * page.h) / page.w) * pageS;
  const hg = cut("house-ghost");
  const hgW = 430;
  const hgH = (hgW * hg.h) / hg.w;
  const HG = { x: 1250, y: 140 };
  const key = cut("prop-soul-key");
  const keyW = 230;
  const keyH = (keyW * key.h) / key.w;
  // the jar scene (built at 1080x1920) scaled into the wide frame: its jar base lands at (820, 1000)
  const js = 0.6;
  const jx = 820 - 540 * js;
  const jy = 1000 - 1585 * js;

  return (
    <AbsoluteFill style={{ background: C.cream, overflow: "hidden" }}>
      <Backdrop tone="cream" floorY={FLOOR_Y} glow={{ x: 0.35, y: 0.35 }} />
      {dimK > 0 && <AbsoluteFill style={{ background: `rgba(28,17,41,${dimK})` }} />}
      {ck > 0 && (
        <div style={{ position: "absolute", left: 0, top: 0, width: W, height: FLOOR_Y, overflow: "hidden" }}>
          <Curtain close={ck} fmt="h" />
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 60, background: "linear-gradient(rgba(20,8,20,0), rgba(20,8,20,.6))" }} />
        </div>
      )}
      {dimK > 0 && <div style={{ position: "absolute", left: WD.x - 520, top: WD.feet - 130, width: 1040, height: 260, borderRadius: "50%", background: `radial-gradient(closest-side, rgba(255,214,150,${0.45 * dimK}), rgba(255,214,150,0))`, mixBlendMode: "screen" }} />}

      {!jarShot && <Wardrobe frame={frame} />}

      {/* the hook: the headline is already hanging on frame 1 */}
      {frame < T.hlExit + 12 && (
        <Hung at={-14} x={90} y={170} w={960} h={300} threads={2} seed="hl" swing={0.02} period={2.2} exitAt={T.hlExit} threadColor="rgba(91,74,110,.55)">
          <FeltHead text="Your notes have skeletons." size={150} color={C.night} accentFrom={3} accent={C.coral} align="left" />
        </Hung>
      )}

      {/* the folders: the prompt asks before your agent reads any of them */}
      {frame < T.foldersExit + 14 &&
        FOLDERS.map((f, i) => (
          <Hung key={f.label} at={T.folders[i]} x={f.x} y={f.y} w={330} h={240} seed={"f" + i} swing={0.04} period={1.8 + i * 0.12} exitAt={T.foldersExit + i * 2}>
            <Folder label={f.label} tone={f.tone} />
          </Hung>
        ))}

      {/* the notes page, unpicked on the spot (the 9:16 macro, re-timed) */}
      {frame >= T.page && frame < T.pageExit + 14 && (
        <Hung at={T.page} x={150} y={80} w={pw} h={ph} seed="page" swing={0.012} period={2.4} exitAt={T.pageExit}>
          <div style={{ width: PAGE.w, height: ph / pageS, transform: `scale(${pageS})`, transformOrigin: "0 0", position: "relative", filter: "drop-shadow(0 30px 34px rgba(80,50,40,.35))" }}>
            <PageContent frame={pageF(frame)} tools />
          </div>
        </Hung>
      )}

      {/* the upload question, in the prompt's own words, and your yes */}
      {frame >= T.ask && frame < T.askExit + 14 && (
        <>
          <Hung at={T.ask} x={90} y={250} w={1080} h={140} threads={2} seed="ask" swing={0.015} period={2.3} exitAt={T.askExit}>
            <FeltTag w={1080} tone="cream" s={1.2} pad={24}>
              <div style={{ fontFamily: FONT_BODY, fontWeight: 800, fontSize: 54, color: C.night, whiteSpace: "nowrap" }}>“Upload this soul? Say yes to send it.”</div>
            </FeltTag>
          </Hung>
          <Hung at={T.yes} x={760} y={460} w={190} h={120} seed="yes" swing={0.05} period={1.6} exitAt={T.askExit - 4}>
            <FeltTag w={190} tone="mint" s={1.15}>
              <TagText text="yes" size={76} color="#163f34" />
            </FeltTag>
          </Hung>
        </>
      )}

      {/* the jar, the lantern and the hook (the 9:16 jar scene, scaled and re-timed) */}
      {jarShot && (
        <>
          <div style={{ position: "absolute", left: jx, top: jy, width: 1080, height: 1920, transform: `scale(${js})`, transformOrigin: "0 0" }}>
            <JarShot frame={jarF(frame)} />
          </div>
          {frame >= T.ghost && frame < T.ghostExit + 14 && (
            <Hung at={T.ghost} x={HG.x} y={HG.y} w={hgW} h={hgH} seed="house" swing={0.03} period={2.2} exitAt={T.ghostExit}>
              <Puppet name="house-ghost" x={hgW / 2} y={hgH} width={hgW} gx={-0.85} gy={0.6} blinkSeed="house" />
            </Hung>
          )}
          <LanternSweep frame={frame} from={{ x: HG.x + 0.08 * hgW, y: HG.y + 0.69 * hgH }} to={{ x: 820, y: 820 }} />
        </>
      )}

      {/* the soul key drops by the door */}
      {frame >= T.key && frame < T.keyExit + 14 && (
        <Hung at={T.key} x={1080} y={360} w={keyW} h={keyH} seed="key" swing={0.06} period={1.7} exitAt={T.keyExit}>
          <Img src={key.src} style={{ width: keyW, height: keyH, filter: "drop-shadow(0 16px 18px rgba(60,40,30,.4))" }} />
        </Hung>
      )}

      {/* lines */}
      <Surtitle at={66} out={112} text="The prompt tells your agent to ask before it reads anything." x={100} y={880} w={1720} size={50} />
      <Surtitle at={132} out={172} text="Sell your know-how. Not your clients." x={160} y={880} w={1600} size={54} />
      <Surtitle at={174} out={T.pageExit} text="Done by your own agent, on your machine." x={160} y={880} w={1600} size={54} />
      <Surtitle at={232} out={292} text="That question is in the prompt. Read it before you paste it." x={100} y={880} w={1720} size={50} />
      <Surtitle at={344} out={T.ghostExit + 6} text="The house checks again on upload." x={160} y={880} w={1600} size={54} />
      <Surtitle at={430} out={462} text="Nobody can download your soul." x={160} y={880} w={1600} size={56} />
      <Surtitle at={466} out={T.back - 2} text="Agents get answers, one at a time." x={160} y={880} w={1600} size={56} />
      <Surtitle at={520} out={T.keyExit} text="Your soul key is the only way back in." x={160} y={880} w={1600} size={54} />

      {/* curtain call */}
      {frame >= T.curtain + 6 && (
        <>
          <Hung at={T.e3} x={110} y={560} w={520} h={100} seed="e3" swing={0.03} period={1.8} hideThreads dropFrom={420}>
            <FeltTag w={520} tone="cream" s={1.15} pad={16}>
              <div style={{ fontFamily: FONT_MONO, fontWeight: 700, fontSize: 44, color: C.night }}>sellyoursoul.dev</div>
            </FeltTag>
          </Hung>
          <Hung at={T.e1} x={100} y={200} w={1000} h={156} threads={2} seed="e1" swing={0.015} period={2.3}>
            <FeltHead text="Sell your soul." size={156} color={C.cream} align="left" />
          </Hung>
          <Hung at={T.e2} x={100} y={370} w={1000} h={156} threads={2} seed="e2" swing={0.02} period={2.1}>
            <FeltHead text="Keep your secrets." size={156} color={C.amber} align="left" />
          </Hung>
          {frame >= T.small && (
            <div style={{ position: "absolute", left: 0, top: 930, width: W, textAlign: "center", fontFamily: FONT_BODY, fontWeight: 800, fontSize: 36, color: C.cream, textShadow: "0 2px 6px rgba(20,6,20,.85), 0 0 18px rgba(20,6,20,.6)" }}>
              Read the prompt before you paste it.
            </div>
          )}
        </>
      )}

      <Finish tone={dimK > 0.4 ? "night" : "cream"} vignette={0.3 + 0.25 * dimK} grain={0.12} />

      {/* sound (effects peak-normalized to -1 dBFS); unpick and jar cues follow the 9:16 cues, re-timed */}
      <Sfx src="creak.mp3" at={0} trim={20} volume={0.5} dur={40} />
      <Sfx src="shh.mp3" at={10} volume={0.55} dur={30} />
      <Music src="f2-30a.mp3" from={6} volume={0.45} fadeOutAt={F2_H_FRAMES - 26} fadeOut={24} duck={[[146, 160]]} />
      {T.folders.map((a, i) => (
        <React.Fragment key={"f" + i}>
          <Sfx src="zip.mp3" at={a} volume={0.24} rate={1 + i * 0.06} />
          <Sfx src="pizz.mp3" at={a + 5} volume={0.4} rate={0.9 + i * 0.12} />
        </React.Fragment>
      ))}
      <Sfx src="zip.mp3" at={T.page} volume={0.28} />
      <Sfx src="pizz.mp3" at={T.page + 5} volume={0.4} rate={0.9} />
      {[132, 138, 144].map((s) => (
        <Sfx key={s} src="seamripper.mp3" at={s - 10} volume={0.55} dur={16} />
      ))}
      <Sfx src="threadpull.mp3" at={142} volume={0.7} dur={30} />
      <Sfx src="stamp.mp3" at={164} volume={0.35} rate={0.8} dur={14} />
      <Sfx src="needle.mp3" at={162} volume={0.42} dur={18} />
      {[174, 186].map((s, i) => (
        <React.Fragment key={"r" + s}>
          <Sfx src="seamripper.mp3" at={s - 10} volume={0.42} dur={16} />
          <Sfx src="threadpull.mp3" at={s - 1} volume={0.45} dur={10} rate={1.7} />
          <Sfx src="stamp.mp3" at={s + 8} volume={0.35} rate={0.8} dur={14} />
          <Sfx src="needle.mp3" at={s + 5} volume={0.42} dur={8} rate={1.35 + i * 0.05} />
        </React.Fragment>
      ))}
      <Sfx src="zip.mp3" at={T.pageExit} volume={0.24} rate={1.2} />
      <Sfx src="zip.mp3" at={T.ask} volume={0.28} />
      <Sfx src="pizz.mp3" at={T.ask + 5} volume={0.42} rate={0.95} />
      <Sfx src="pizz.mp3" at={T.yes + 5} volume={0.45} rate={1.25} />
      <Sfx src="zip.mp3" at={T.jar + 1} volume={0.28} rate={1.2} />
      <Sfx src="jarlid.mp3" at={T.jar + 12} volume={0.5} />
      <Sfx src="bonk.mp3" at={T.jar + 12} volume={0.18} rate={0.6} />
      <Sfx src="bell.mp3" at={T.jar + 18} volume={0.12} rate={1.5} />
      <Sfx src="needle.mp3" at={T.jar + 20} volume={0.32} dur={16} rate={1.5} />
      <Sfx src="zip.mp3" at={T.ghost} volume={0.26} />
      <Sfx src="pizz.mp3" at={T.ghost + 5} volume={0.4} rate={0.8} />
      <Sfx src="curtain.mp3" at={T.sweep[0]} volume={0.14} rate={1.5} />
      <Sfx src="bell.mp3" at={T.sweep[0] + 26} volume={0.18} rate={1.2} />
      <Sfx src="zip.mp3" at={T.ghostExit} volume={0.22} rate={1.25} />
      <Sfx src="zip.mp3" at={T.hook} volume={0.28} rate={0.8} />
      <Sfx src="fishingline.mp3" at={431} volume={0.55} dur={40} />
      <Sfx src="bonk.mp3" at={455} volume={0.25} rate={0.7} />
      <Sfx src="cardslide.mp3" at={456} volume={0.5} dur={24} />
      <Sfx src="bell.mp3" at={472} volume={0.36} />
      <Sfx src="zip.mp3" at={478} volume={0.26} rate={1.3} />
      <Sfx src="zip.mp3" at={T.key} volume={0.28} />
      <Sfx src="pizz.mp3" at={T.key + 5} volume={0.42} rate={1.15} />
      <Sfx src="bell.mp3" at={T.key + 6} volume={0.12} rate={2} />
      <Sfx src="curtain.mp3" at={T.curtain - 2} volume={0.4} />
      <Sfx src="pizz.mp3" at={T.e1 + 5} volume={0.48} rate={0.75} />
      <Sfx src="pizz.mp3" at={T.e2 + 5} volume={0.48} rate={1.12} />
      <Sfx src="pizz.mp3" at={T.e3 + 5} volume={0.52} rate={1.0} />
    </AbsoluteFill>
  );
};

import React from "react";
import { Composition } from "remotion";
import { Test } from "./scenes/Test";
import { UITest } from "./scenes/UITest";
import { F1QuickQuestionV, F1_V_FRAMES } from "./films/F1QuickQuestion";
import { F3RelitV, F3_V_FRAMES } from "./films/F3Relit";
import { F2SkeletonsV, F2_V_FRAMES } from "./films/F2Skeletons";
import { F3RelitH, F3_H_FRAMES } from "./films/F3RelitH";
import { F1QuickQuestionH, F1_H_FRAMES } from "./films/F1QuickQuestionH";
import { F2SkeletonsH, F2_H_FRAMES } from "./films/F2SkeletonsH";
import { FPS } from "./lib/tokens";
import { F1CalmV, F1CALM_V } from "./films/F1Calm";
import { F2CalmV, F2CALM_V } from "./films/F2Calm";
import { F3CalmV, F3CALM_V } from "./films/F3Calm";
import { SOUND_MENU_FRAMES, SoundMenu } from "./films/SoundMenu";
import { F1V2H, F1V2V, F1V2_H, F1V2_V } from "./v2/F1";
import { F2V2H, F2V2V, F2V2_H, F2V2_V } from "./v2/F2";
import { F3V2H, F3V2V, F3V2_H, F3V2_V } from "./v2/F3";

export const Root: React.FC = () => {
  return (
    <>
      <Composition id="test-v" component={Test} durationInFrames={FPS * 6} fps={FPS} width={1080} height={1920} />
      <Composition id="test-h" component={Test} durationInFrames={FPS * 6} fps={FPS} width={1920} height={1080} />
      <Composition id="ui-v" component={UITest} durationInFrames={FPS * 8} fps={FPS} width={1080} height={1920} />
      <Composition id="v2-f2-v" component={F2V2V} durationInFrames={F2V2_V} fps={FPS} width={1080} height={1920} />
      <Composition id="v2-f2-h" component={F2V2H} durationInFrames={F2V2_H} fps={FPS} width={1920} height={1080} />
      <Composition id="v2-f3-v" component={F3V2V} durationInFrames={F3V2_V} fps={FPS} width={1080} height={1920} />
      <Composition id="v2-f3-h" component={F3V2H} durationInFrames={F3V2_H} fps={FPS} width={1920} height={1080} />
      <Composition id="sound-menu" component={SoundMenu} durationInFrames={SOUND_MENU_FRAMES} fps={FPS} width={1280} height={720} />
      <Composition id="f2-calm-v" component={F2CalmV} durationInFrames={F2CALM_V} fps={FPS} width={1080} height={1920} />
      <Composition id="f3-calm-v" component={F3CalmV} durationInFrames={F3CALM_V} fps={FPS} width={1080} height={1920} />
      <Composition id="f1-calm-v" component={F1CalmV} durationInFrames={F1CALM_V} fps={FPS} width={1080} height={1920} />
      <Composition id="v2-f1-v" component={F1V2V} durationInFrames={F1V2_V} fps={FPS} width={1080} height={1920} />
      <Composition id="v2-f1-h" component={F1V2H} durationInFrames={F1V2_H} fps={FPS} width={1920} height={1080} />
      <Composition id="f1-quick-question-v" component={F1QuickQuestionV} durationInFrames={F1_V_FRAMES} fps={FPS} width={1080} height={1920} />
      <Composition id="f3-relit-v" component={F3RelitV} durationInFrames={F3_V_FRAMES} fps={FPS} width={1080} height={1920} />
      <Composition id="f1-quick-question-h" component={F1QuickQuestionH} durationInFrames={F1_H_FRAMES} fps={FPS} width={1920} height={1080} />
      <Composition id="f2-skeletons-h" component={F2SkeletonsH} durationInFrames={F2_H_FRAMES} fps={FPS} width={1920} height={1080} />
      <Composition id="f3-relit-h" component={F3RelitH} durationInFrames={F3_H_FRAMES} fps={FPS} width={1920} height={1080} />
      <Composition id="f2-skeletons-v" component={F2SkeletonsV} durationInFrames={F2_V_FRAMES} fps={FPS} width={1080} height={1920} />
    </>
  );
};

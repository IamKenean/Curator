import React from "react";
import { AbsoluteFill, Audio, Composition, Sequence, staticFile, useCurrentFrame } from "remotion";
import blindDrag from "../public/shots/blind.json";
import filmTaps from "../public/shots/film.json";
import friendsTaps from "../public/shots/friends.json";
import sendTaps from "../public/shots/send.json";
import voteTaps from "../public/shots/vote.json";
import { C, Cam, F, FULL, PHONE, Phone, at, mixCam } from "./kit";
import T from "./timeline.json";

type Scene = keyof typeof T.scenes;
const len = (k: Scene) => T.scenes[k][1] - T.scenes[k][0];
const linear = (t: number) => t;

/** One of the app's own splash lines, edge to edge, with a slow push. `skip` cuts into it after the fade. */
const line = (shot: string, last: number, skip = 0): React.FC => () => {
  const f = useCurrentFrame();
  return <Phone shot={shot} src={f + skip} last={last} cam={mixCam({ ...FULL, y: 418 }, { ...FULL, y: 418, s: 2.92 }, at(f, [0, 160], [0, 1], linear))} />;
};

/** The line in its own language, then in on the translation as it fades up. */
const YiYi = () => {
  const f = useCurrentFrame();
  return <Phone shot="yiyi" src={f} last={167} cam={mixCam(mixCam({ ...FULL, y: 418 }, { ...FULL, y: 418, s: 2.82 }, at(f, [0, 60], [0, 1], linear)), { ...FULL, s: 2.98, y: 470 }, at(f, [48, 104], [0, 1]))} />;
};
const Lines = () => {
  const f = useCurrentFrame();
  return <Phone shot="lines" src={f} last={149} cam={mixCam({ ...FULL, s: 2.75, y: 400 }, PHONE, at(f, [14, 60], [0, 1]))} />;
};
const Film = () => {
  const f = useCurrentFrame();
  const page = mixCam({ ...FULL, y: 330 }, { ...FULL, s: 2.86, y: 470 }, at(f, [118, 190], [0, 1]));
  return <Phone shot="film" src={f} last={234} presses={filmTaps} cam={f < 56 ? mixCam(PHONE, { ...PHONE, s: 2.3, y: 380 }, at(f, [0, 56], [0, 1], linear)) : page} />;
};
const Send = () => {
  const f = useCurrentFrame();
  return <Phone shot="send" src={f} last={174} presses={sendTaps} cam={mixCam(PHONE, { ...FULL, y: 420, s: 2.7 }, at(f, [20, 70], [0, 1]))} />;
};
const Friends = () => {
  const f = useCurrentFrame();
  return <Phone shot="friends" src={f} last={174} presses={friendsTaps} cam={mixCam({ ...FULL, y: 400 }, PHONE, at(f, [84, 124], [0, 1]))} />;
};
const Blind = () => {
  const f = useCurrentFrame();
  return <Phone shot="blind" src={f} last={219} drag={blindDrag} cam={mixCam(PHONE, { ...PHONE, s: 2.3, y: 455 }, at(f, [0, 180], [0, 1], linear))} />;
};
const Taste = () => {
  const f = useCurrentFrame();
  return <Phone shot="taste" src={f} last={109} cam={mixCam({ ...FULL, y: 390 }, { ...FULL, y: 500 }, at(f, [10, 80], [0, 1]))} />;
};
const Vote = () => {
  const f = useCurrentFrame();
  return <Phone shot="vote" src={f} last={109} presses={voteTaps} cam={{ ...FULL, y: 400, s: 2.7 + f * 0.0007 }} />;
};
const Nadia = () => {
  const f = useCurrentFrame();
  return <Phone shot="nadia" src={f} last={109} cam={mixCam({ ...FULL, y: 400 }, PHONE, at(f, [10, 80], [0, 1]))} />;
};

const STILLS = ["portrait", "louis", "space", "blade", "godfather", "paradiso", "sunrise", "blood", "yiyi", "prestige", "sunset2", "sunset"];
const Montage = () => {
  const f = useCurrentFrame();
  const shot = STILLS[Math.floor(f / 9)];
  // After the last still: black until the ending.
  return shot ? <Phone shot={shot} src={34} last={99} cam={{ ...FULL, y: 418, s: 2.76 + f * 0.002 }} /> : null;
};

const Gold = () => {
  const f = useCurrentFrame();
  const show = { opacity: at(f, [186, 206], [0, 1]) };
  return (
    <AbsoluteFill style={{ textAlign: "center" }}>
      <Phone shot="gold" src={f} last={289} cam={{ ...FULL, y: 426 + 30, s: 2.76 + f * 0.0006 } as Cam} />
      {/* The only words in the trailer that are not in the app. */}
      <div style={{ position: "absolute", left: 0, right: 0, top: 1400, fontFamily: F.display, fontSize: 32, letterSpacing: 5, color: C.text, ...show }}>COMING SOON TO IPHONE</div>
      <div style={{ position: "absolute", left: 110, right: 110, top: 1620, fontFamily: F.ui, fontWeight: 500, fontSize: 22, lineHeight: "32px", color: "#858585", ...show }}>Film data and images from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</div>
      <AbsoluteFill style={{ background: "#000", opacity: at(f, [272, 287], [0, 1]) }} />
    </AbsoluteFill>
  );
};

const SCENES: Record<Scene, React.FC> = {
  sunset: line("sunset", 129), yiyi: YiYi, blade: line("blade", 119, 8),
  prestige: line("prestige", 79, 18), jaws: line("jaws", 79, 20), hot: line("hot", 69, 22), t2: line("t2", 69, 22), bingo: line("bingo", 69, 22),
  lines: Lines, oz: line("oz", 79, 8), film: Film, louis: line("louis", 117, 6), send: Send, friends: Friends,
  blood: line("blood", 117, 6), blind: Blind, taste: Taste, paradiso: line("paradiso", 99, 8), vote: Vote, nadia: Nadia, montage: Montage, gold: Gold
};
const Trailer = () => (
  <AbsoluteFill style={{ background: "#000" }}>
    {(Object.keys(SCENES) as Scene[]).map((k) => {
      const View = SCENES[k];
      return <Sequence key={k} name={k} from={T.scenes[k][0]} durationInFrames={len(k)}><View /></Sequence>;
    })}
    <Audio src={staticFile("score.wav")} />
  </AbsoluteFill>
);
export const Root = () => <Composition id="Trailer" component={Trailer} durationInFrames={T.total} fps={T.fps} width={1080} height={1920} />;

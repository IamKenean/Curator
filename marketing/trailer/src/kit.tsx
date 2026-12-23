import React from "react";
import { AbsoluteFill, Easing, Img, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from "remotion";

// Curator/src/lib/premadeAppThemes.ts (Midnight) and src/theme/typography.ts
export const C = { bg: "#000000", red: "#FF3344", text: "#FFFFFF", muted: "#B0B0B0" };
export const F = { display: "Archivo Black", ui: "Space Grotesk" };

if (typeof document !== "undefined") {
  const wait = delayRender("fonts");
  Promise.all([
    new FontFace(F.display, `url(${staticFile("fonts/archivo-black-latin-400-normal.woff2")})`),
    new FontFace(F.ui, `url(${staticFile("fonts/space-grotesk-latin-500-normal.woff2")})`, { weight: "500" })
  ].map((f) => f.load().then((x) => document.fonts.add(x)))).then(() => continueRender(wait));
}

export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
export const inOut = Easing.bezier(0.65, 0, 0.25, 1);
export const out = Easing.bezier(0.16, 1, 0.3, 1);
export const at = (f: number, xs: number[], ys: number[], easing = inOut) => interpolate(f, xs, ys, { ...clamp, easing });

export type Press = { at: number; x: number; y: number };
/** Camera: `s` video px per app point; app point (x, y) sits at video point (540, sy). */
export type Cam = { s: number; x: number; y: number; sy: number };
export const mixCam = (a: Cam, b: Cam, t: number): Cam => ({ s: a.s + (b.s - a.s) * t, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, sy: a.sy + (b.sy - a.sy) * t });
/** Whole phone, edge to edge top to bottom. */
export const PHONE: Cam = { s: 2.12, x: 196.5, y: 426, sy: 960 };
/** App fills the frame edge to edge. */
export const FULL: Cam = { s: 2.76, x: 196.5, y: 426, sy: 960 };

const frameSrc = (shot: string, n: number) => staticFile(`shots/${shot}/${String(n).padStart(4, "0")}.jpg`);

export const Phone: React.FC<{ shot: string; src: number; last: number; cam: Cam; presses?: Press[]; drag?: { i: number; x: number; y: number }[] }> = ({ shot, src, last, cam, presses = [], drag = [] }) => {
  const n = Math.max(0, Math.min(last, Math.round(src)));
  const finger = drag.find((d) => d.i === n);
  return (
    <div style={{ position: "absolute", left: 540, top: cam.sy, width: 393, height: 852, transformOrigin: "0 0", transform: `scale(${cam.s}) translate(${-cam.x}px, ${-cam.y}px)` }}>
      <div style={{ position: "absolute", inset: -9, borderRadius: 64, background: "#1c1c1e", border: "1px solid #48484a", boxSizing: "border-box" }} />
      <div style={{ position: "absolute", inset: 0, borderRadius: 55, overflow: "hidden", background: C.bg }}>
        <Img src={frameSrc(shot, n)} style={{ width: 393, height: 852, display: "block" }} />
        <StatusBar />
        {presses.map((p) => {
          const t = n - p.at + 5;
          if (t < 0 || t > 18) return null;
          const o = interpolate(t, [0, 4, 9, 18], [0, 1, 1, 0], clamp);
          return <Dot key={p.at} x={p.x} y={p.y} o={o} s={interpolate(t, [0, 5, 9, 18], [1.5, 0.85, 1, 1.5], clamp)} />;
        })}
        {finger ? <Dot x={finger.x} y={finger.y} o={0.9} s={0.9} /> : null}
      </div>
    </div>
  );
};
const Dot: React.FC<{ x: number; y: number; o: number; s: number }> = ({ x, y, o, s }) => (
  <div style={{ position: "absolute", left: x - 22, top: y - 22, width: 44, height: 44, borderRadius: 22, background: "rgba(255,255,255,0.28)", border: "1.5px solid rgba(255,255,255,0.75)", boxSizing: "border-box", opacity: o, transform: `scale(${s})` }} />
);
const StatusBar = () => (
  <>
    <div style={{ position: "absolute", left: 134, top: 11, width: 125, height: 36, borderRadius: 18, background: "#000" }} />
    <div style={{ position: "absolute", left: 52, top: 19, fontFamily: F.ui, fontWeight: 500, fontSize: 16, color: "#fff" }}>9:41</div>
    <svg style={{ position: "absolute", left: 298, top: 22 }} width="66" height="14" viewBox="0 0 66 14" fill="#fff">
      <rect x="0" y="9" width="3" height="4" rx="1" /><rect x="5" y="6" width="3" height="7" rx="1" /><rect x="10" y="3" width="3" height="10" rx="1" /><rect x="15" y="0" width="3" height="13" rx="1" />
      <rect x="33.5" y="0.5" width="26" height="12" rx="3.5" fill="none" stroke="#fff" opacity="0.5" /><rect x="35.5" y="2.5" width="22" height="8" rx="2" /><rect x="61.5" y="4.5" width="2" height="4" rx="1" opacity="0.5" />
    </svg>
    <div style={{ position: "absolute", left: 127, bottom: 8, width: 139, height: 5, borderRadius: 3, background: "#fff" }} />
  </>
);

import { AbsoluteFill, Easing, Sequence, continueRender, delayRender, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { useState } from "react";
import { C, EASE, FPS, type Cues } from "./cues";
import { Abertura } from "./scenes/Abertura";
import { Marca } from "./scenes/Marca";
import { Plataforma } from "./scenes/Plataforma";
import { Caso1 } from "./scenes/Caso1";
import { Caso2 } from "./scenes/Caso2";
import { Fechamento } from "./scenes/Fechamento";

export type FilmProps = { cues: Cues | null; ev: Record<string, number> };
// at(event id) and w(spoken word, nth) give frames relative to the scene's start.
export type SceneProps = { at: (id: string) => number; w: (word: string, nth?: number) => number };

type Kind = "wipe" | "zoom" | "push";
const SCENES: Record<string, { C: (p: SceneProps) => React.ReactNode; enter: Kind }> = {
  abertura: { C: Abertura, enter: "zoom" },
  marca: { C: Marca, enter: "wipe" },
  plataforma: { C: Plataforma, enter: "zoom" },
  caso1: { C: Caso1, enter: "wipe" },
  caso2: { C: Caso2, enter: "push" },
  fechamento: { C: Fechamento, enter: "zoom" },
};

const T = 8; // frames per side of a transition; cuts sit mid-pause between VO blocks
const ease = (f: number, a: number, b: number, from: number, to: number, e = EASE) =>
  interpolate(f, [a, b], [from, to], { easing: e, extrapolateLeft: "clamp", extrapolateRight: "clamp" });

const Shot = ({ children, enter, exit, first, last }: { children: React.ReactNode; enter: Kind; exit: Kind | null; first: boolean; last: boolean }) => {
  const f = useCurrentFrame();
  const { durationInFrames: d } = useVideoConfig();
  let opacity = 1, scale = 1 + 0.03 * (f / d), x = 0; // slow push keeps long holds moving
  if (!first && enter === "zoom") { opacity *= ease(f, 0, T, 0, 1); scale *= ease(f, 0, T, 0.94, 1); }
  if (!first && enter === "push") { opacity *= ease(f, 0, T, 0, 1); x += ease(f, 0, T, 180, 0); }
  if (!last && exit === "zoom") { opacity *= ease(f, d - T, d, 1, 0); scale *= ease(f, d - T, d, 1, 1.14); }
  if (!last && exit === "push") { opacity *= ease(f, d - T, d, 1, 0); x += ease(f, d - T, d, 0, -180); }
  return <AbsoluteFill style={{ opacity, transform: `translateX(${x}px) scale(${scale})` }}>{children}</AbsoluteFill>;
};

// Brand-blue panel that sweeps over the cut: covers on the way in, uncovers on the way out.
const Wipe = () => {
  const f = useCurrentFrame();
  const x = f < T
    ? ease(f, 0, T, -105, 0, Easing.in(Easing.cubic))
    : ease(f, T, 2 * T, 0, 105, Easing.out(Easing.cubic));
  return (
    <AbsoluteFill style={{ transform: `translateX(${x}%)` }}>
      <AbsoluteFill style={{ background: C.accent }} />
      <div style={{ position: "absolute", top: 0, bottom: 0, right: -60, width: 60, background: C.navy }} />
    </AbsoluteFill>
  );
};

function useFonts() {
  const [handle] = useState(() => delayRender("fonts"));
  useState(() => {
    const faces = [
      new FontFace("Inter", `url(${staticFile("fonts/inter.woff2")}) format("woff2")`, { weight: "100 900" }),
      new FontFace("Jakarta", `url(${staticFile("fonts/plus-jakarta-sans/plus-jakarta-sans-latin-wght-normal.woff2")}) format("woff2")`, { weight: "200 800" }),
    ];
    Promise.all(faces.map((x) => x.load())).then((ls) => { ls.forEach((x) => document.fonts.add(x)); continueRender(handle); });
  });
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

export const Film = ({ cues, ev }: FilmProps) => {
  useFonts();
  if (!cues) return null;
  const n = cues.scenes.length;
  return (
    <AbsoluteFill style={{ background: C.bg, fontFamily: "Inter, sans-serif", color: C.text, fontFeatureSettings: '"tnum" 1, "cv11" 1' }}>
      {cues.scenes.map((s, i) => {
        const from = Math.round(s.start * FPS);
        const { C: Scene, enter } = SCENES[s.id];
        const exit = i < n - 1 ? SCENES[cues.scenes[i + 1].id].enter : null;
        const rel = (t: number) => Math.round((t - s.start) * FPS);
        const at = (id: string) => {
          if (!(id in ev)) throw new Error(`unknown event ${id}`);
          return rel(ev[id]);
        };
        const w = (word: string, nth = 0) => {
          const hit = cues.words.filter((x) => x.scene === s.id && norm(x.t) === norm(word))[nth];
          if (!hit) throw new Error(`word ${word} not in scene ${s.id}`);
          return rel(hit.start);
        };
        return (
          <Sequence key={s.id} from={from} durationInFrames={Math.round(s.end * FPS) - from} name={s.id}>
            <Shot enter={enter} exit={exit} first={i === 0} last={i === n - 1}>
              <Scene at={at} w={w} />
            </Shot>
          </Sequence>
        );
      })}
      {cues.scenes.slice(1).map((s) =>
        SCENES[s.id].enter === "wipe" ? (
          <Sequence key={`wipe-${s.id}`} from={Math.round(s.start * FPS) - T} durationInFrames={2 * T} name={`wipe ${s.id}`}>
            <Wipe />
          </Sequence>
        ) : null,
      )}
    </AbsoluteFill>
  );
};

import { useCurrentFrame } from "remotion";
import { prog } from "./cues";
import { LOGO, LOGO_VIEWBOX } from "./logoPaths";

const BLUE = "#0E7AFF";
const NAVY = "#0B1B33";

// Urca logo assembled in parts: the two waves wipe in left to right, then the letters rise
// out of a baseline mask one by one. `at` = frame (relative to the caller) the build starts.
export const Logo = ({ at, width, waves = BLUE, letters = NAVY, symbolOnly }: { at: number; width: number; waves?: string; letters?: string; symbolOnly?: boolean }) => {
  const f = useCurrentFrame();
  const id = `lg${at}${width}`;
  const w1 = prog(f, at, 16);
  const w2 = prog(f, at + 5, 16);
  const vbW = symbolOnly ? 500 : LOGO_VIEWBOX.w;
  const glyphs = (["u", "r", "c", "a"] as const).map((k, i) => ({ k, p: prog(f, at + 14 + i * 3, 12) }));
  return (
    <svg width={width} height={(width * LOGO_VIEWBOX.h) / vbW} viewBox={`0 0 ${vbW} ${LOGO_VIEWBOX.h}`} style={{ overflow: "visible" }}>
      <defs>
        <clipPath id={`${id}a`}><rect x={-10} y={-20} width={520 * w1} height={400} /></clipPath>
        <clipPath id={`${id}b`}><rect x={-10} y={-20} width={520 * w2} height={400} /></clipPath>
        <clipPath id={`${id}t`}><rect x={500} y={0} width={900} height={LOGO_VIEWBOX.h} /></clipPath>
      </defs>
      <g clipPath={`url(#${id}a)`} transform={`translate(${(1 - w1) * -40} 0)`}>
        <path d={LOGO.waveTop} fill={waves} />
      </g>
      <g clipPath={`url(#${id}b)`} transform={`translate(${(1 - w2) * -40} 0)`}>
        <path d={LOGO.waveBottom} fill={waves} />
      </g>
      {symbolOnly ? null : (
        <g clipPath={`url(#${id}t)`}>
          {glyphs.map(({ k, p }) => (
            <path key={k} d={LOGO[k]} fill={letters} transform={`translate(0 ${(1 - p) * 240})`} />
          ))}
        </g>
      )}
    </svg>
  );
};

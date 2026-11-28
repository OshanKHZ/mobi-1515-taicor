import { AbsoluteFill, interpolate, interpolateColors, useCurrentFrame } from "remotion";
import { C, DISPLAY, EASE, prog, rise } from "../cues";
import type { SceneProps } from "../Film";

// Faint street grid; routes draw in from the first frame.
const ROUTES = [
  "M 980 160 C 1180 220, 1300 380, 1440 520 S 1700 760, 1900 820",
  "M 1040 980 C 1160 820, 1300 700, 1440 520 S 1620 260, 1880 180",
  "M 960 560 L 1440 520 L 1900 500",
];

// A line whose words sit pale and turn dark as each one is spoken.
const Spoken = ({ words, f, color, style }: { words: [string, number][]; f: number; color: string; style: React.CSSProperties }) => (
  <div style={style}>
    {words.map(([text, start], i) => {
      const p = prog(f, start - 2, 7);
      return (
        <span key={i} style={{ color: interpolateColors(p, [0, 1], [C.ghost, color]), display: "inline-block", marginRight: "0.24em", transform: `translateY(${(1 - p) * 6}px)` }}>
          {text}
        </span>
      );
    })}
  </div>
);

export const Abertura = ({ at, w }: SceneProps) => {
  const f = useCurrentFrame();
  const draw = interpolate(f, [0, 60], [0.12, 0], { easing: EASE, extrapolateRight: "clamp" });
  const pin = Math.max(0.35, prog(f, at("ab.stop"), 10)); // stop already sketched on frame 0 (thumbnail)
  const dim = prog(f, at("ab.dim"), 12);
  const clock = interpolate(f, [at("ab.stop"), at("ab.stop") + 300], [0, 360], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const line2 = prog(f, w("saber") - 4, 8);
  const big: React.CSSProperties = { fontFamily: DISPLAY, fontSize: 112, fontWeight: 700, letterSpacing: -4, lineHeight: 1.04 };

  return (
    <AbsoluteFill>
      <svg width={1920} height={1080} style={{ position: "absolute" }}>
        {ROUTES.map((d, i) => (
          <path key={i} d={d} fill="none" stroke={C.lineStrong} strokeWidth={14} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={draw} />
        ))}
        <g opacity={pin} transform={`translate(1440 520) scale(${0.85 + 0.15 * pin})`}>
          <circle r={110} fill={C.azul50} transform={`scale(${1 + 0.06 * Math.sin(f / 9)})`} />
          <circle r={86} fill={C.bg} stroke={C.navy} strokeWidth={4} />
          <circle r={4} fill={C.navy} />
          <line x1={0} y1={0} x2={0} y2={-58} stroke={C.navy} strokeWidth={5} strokeLinecap="round" transform={`rotate(${clock})`} />
          <line x1={0} y1={0} x2={36} y2={0} stroke={C.accent} strokeWidth={5} strokeLinecap="round" transform={`rotate(${clock / 12})`} />
          <g transform="translate(0 140)">
            <rect x={-74} y={-22} width={148} height={44} rx={22} fill={C.navy} />
            <text textAnchor="middle" y={8} fill="#fff" fontSize={22} fontWeight={600} fontFamily="Inter">PARADA</text>
          </g>
        </g>
      </svg>

      <div style={{ position: "absolute", left: 140, top: 300, width: 900 }}>
        <div style={{ position: "relative", display: "inline-block" }}>
          <Spoken f={f} color={dim > 0.5 ? C.faint : C.muted} style={{ fontFamily: DISPLAY, fontSize: 56, fontWeight: 600 }}
            words={[["Onde", w("onde")], ["o", w("o", 1)], ["ônibus", w("onibus")], ["estava?", w("estava")]]} />
          <span style={{ position: "absolute", left: 0, top: "54%", height: 4, background: C.faint, width: `${dim * 100}%` }} />
        </div>
        <div style={{ opacity: line2, transform: `translateY(${(1 - line2) * 20}px)`, marginTop: 26 }}>
          <Spoken f={f} color={C.navy} style={big} words={[["Vale", w("vale")], ["continuar", w("continuar")]]} />
          <Spoken f={f} color={C.navy} style={big} words={[["esperando?", w("esperando")]]} />
        </div>
        <div style={{ ...rise(f, at("ab.risk")), marginTop: 44, display: "inline-flex", alignItems: "center", gap: 14, background: C.warnBg, color: C.warn, fontSize: 34, fontWeight: 600, padding: "14px 28px", borderRadius: 999 }}>
          <span style={{ width: 14, height: 14, borderRadius: 7, background: C.amber }} />
          Conexão em risco
        </div>
      </div>
    </AbsoluteFill>
  );
};

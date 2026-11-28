import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { C, DISPLAY, EASE, prog, rise } from "../cues";
import type { SceneProps } from "../Film";

// Numbers from packages/engine/cases/caso-898-809-santa-cruz.json:
// missed_by 85 s, next 809 11:25:43, alternative arrives 11:16:31 vs 11:35:12 (saves 1121 s = 18min41s).
const L898 = C.accent;
const L809 = "#8a55d6";
const ST = { x: 760, y: 470 };
const DEST = { x: 1560, y: 470 };

const draw = (p: number) => ({ pathLength: 1, strokeDasharray: 1, strokeDashoffset: 1 - p });

const Badge = ({ color, n }: { color: string; n: string }) => (
  <span style={{ background: color, color: "#fff", fontWeight: 700, borderRadius: 10, padding: "4px 14px", fontSize: 30, marginRight: 14 }}>{n}</span>
);

export const Caso2 = ({ at }: SceneProps) => {
  const f = useCurrentFrame();
  const in898 = interpolate(f, [0, 24], [0, 1], { easing: EASE, extrapolateRight: "clamp" });
  const st = prog(f, at("c2.station"), 10);
  const out809 = prog(f, at("c2.station") + 6, 16);
  const risk = prog(f, at("c2.risk"), 10);
  const sim = prog(f, at("c2.sim"), 12);
  const alt = prog(f, at("c2.alt"), 22);
  const dest = prog(f, at("c2.dest"), 10);
  const gain = prog(f, at("c2.gain"), 12);

  return (
    <AbsoluteFill>
      {/* faint street grid: a map, not the protagonist */}
      <svg width={1920} height={1080} style={{ position: "absolute", opacity: 0.9 }}>
        {[...Array(9)].map((_, i) => <line key={`h${i}`} x1={0} x2={1920} y1={90 + i * 120 + ((i * 37) % 50)} y2={60 + i * 120} stroke={C.line} strokeWidth={10} />)}
        {[...Array(12)].map((_, i) => <line key={`v${i}`} y1={0} y2={1080} x1={60 + i * 165} x2={20 + i * 165 + ((i * 53) % 70)} stroke={C.line} strokeWidth={10} />)}
      </svg>
      <svg width={1920} height={1080} style={{ position: "absolute" }}>
        {/* 898 arrives from the left */}
        <path d={`M 160 ${ST.y} L ${ST.x} ${ST.y}`} stroke={L898} strokeWidth={14} strokeLinecap="round" fill="none" {...draw(in898)} />
        {/* 809 leaves the station (towards Sagrado Coração) */}
        <path d={`M ${ST.x} ${ST.y} C ${ST.x + 160} ${ST.y}, ${ST.x + 200} 240, ${ST.x + 420} 240 L 1700 240`} stroke={L809} strokeWidth={14} strokeLinecap="round" fill="none" opacity={1 - 0.6 * risk} {...(risk > 0 ? { strokeDasharray: "2 22" } : draw(out809))} />
        {/* alternative: stay on 898 to Antônio Gomide */}
        <path d={`M ${ST.x} ${ST.y} L ${DEST.x} ${DEST.y}`} stroke={L898} strokeWidth={14} strokeLinecap="round" fill="none" {...draw(alt)} />
        <g opacity={st}>
          <circle cx={ST.x} cy={ST.y} r={30 + 18 * (1 - st)} fill={C.bg} stroke={C.navy} strokeWidth={7} />
          <circle cx={ST.x} cy={ST.y} r={44 + 30 * ((f % 45) / 45)} fill="none" stroke={C.accent} strokeWidth={3} opacity={0.5 * (1 - (f % 45) / 45)} />
        </g>
        <g opacity={dest}>
          <circle cx={DEST.x} cy={DEST.y} r={26 + 16 * (1 - dest)} fill={L898} stroke={C.bg} strokeWidth={6} />
        </g>
        {/* broken transfer */}
        <g opacity={risk} transform={`translate(${ST.x + 130} 340)`}>
          <circle r={34} fill={C.risk} />
          <path d="M -13 -13 L 13 13 M 13 -13 L -13 13" stroke="#fff" strokeWidth={6} strokeLinecap="round" />
        </g>
      </svg>

      <div style={{ ...rise(f, 0, 14, 12), position: "absolute", left: 160, top: 120 }}><div style={{ fontSize: 24, color: C.warn, fontWeight: 600 }}>Conexão em risco · sábado, replay 11h07</div><div style={{ fontFamily: DISPLAY, fontSize: 52, fontWeight: 700, letterSpacing: -1.5, color: C.navy, marginTop: 6 }}>898 → 809 em Santa Cruz</div></div>
      <div style={{ ...rise(f, at("c2.station")), position: "absolute", left: ST.x - 260, top: ST.y + 52, width: 520, textAlign: "center", fontSize: 34, fontWeight: 700 }}>
        Estação Santa Cruz — Norte
      </div>
      <div style={{ ...rise(f, 4, 14, 12), position: "absolute", left: 170, top: ST.y - 72, fontSize: 30 }}><Badge color={L898} n="898" /></div>
      <div style={{ ...rise(f, at("c2.station") + 8), position: "absolute", left: 1730, top: 218, fontSize: 30 }}><Badge color={L809} n="809" /></div>
      <div style={{ ...rise(f, at("c2.risk")), position: "absolute", right: 1920 - ST.x - 80, top: 318, textAlign: "right", fontSize: 28, color: C.risk, fontWeight: 600 }}>
        perdeu a 809 por 85 s · próxima em 18min
      </div>
      <div style={{ ...rise(f, at("c2.dest")), position: "absolute", left: DEST.x - 200, top: DEST.y + 48, width: 400, textAlign: "center", fontSize: 34, fontWeight: 700 }}>
        Antônio Gomide
      </div>

      {/* simulation result */}
      <div style={{ position: "absolute", left: 160, top: 700, width: 1600, display: "flex", gap: 28, alignItems: "stretch", opacity: sim, transform: `translateY(${(1 - sim) * 20}px)` }}>
        <div style={{ flex: 1, border: `2px solid ${C.line}`, borderRadius: 20, padding: "26px 32px", background: C.panel }}>
          <div style={{ fontSize: 26, color: C.muted }}>Esperar a próxima 809</div>
          <div style={{ fontFamily: DISPLAY, fontSize: 60, fontWeight: 700, color: C.muted, marginTop: 6 }}>chega 11h35</div>
        </div>
        <div style={{ flex: 1, border: `2px solid ${alt > 0.3 ? L898 : C.line}`, borderRadius: 20, padding: "26px 32px", opacity: 0.35 + 0.65 * alt }}>
          <div style={{ fontSize: 26, color: C.muted }}>Continuar na 898 até Antônio Gomide</div>
          <div style={{ fontFamily: DISPLAY, fontSize: 60, fontWeight: 700, marginTop: 6, color: C.navy }}>chega 11h16</div>
        </div>
        <div style={{ width: 400, borderRadius: 20, background: C.ok, color: "#fff", padding: "26px 32px", opacity: gain, transform: `scale(${0.94 + 0.06 * gain})` }}>
          <div style={{ fontSize: 26, opacity: 0.9 }}>economia simulada</div>
          <div style={{ fontFamily: DISPLAY, fontSize: 60, fontWeight: 700, marginTop: 6, color: "#fff" }}>18min41s</div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

import { AbsoluteFill, useCurrentFrame } from "remotion";
import { C, DISPLAY, prog, rise } from "../cues";
import type { SceneProps } from "../Film";
import { Logo } from "../Logo";

const HUB = { x: 960, y: 560, s: 250 };
const SOURCES = [
  ["pl.gps", "GPS", 420],
  ["pl.hist", "Histórico", 560],
  ["pl.sig", "Qualidade do sinal", 700],
] as const;
const STEPS = [
  ["pl.s1", "Prever", "chegada estimada", 300],
  ["pl.s2", "Detectar", "ocorrência", 420],
  ["pl.s3", "Investigar", "agente + evidências", 540],
  ["pl.s4", "Decidir", "revisão humana", 660],
  ["pl.out", "Avisar", "aviso no ponto", 780],
] as const;

const Check = ({ p }: { p: number }) => (
  <svg width={40} height={40} viewBox="0 0 44 44">
    <circle cx={22} cy={22} r={20} fill={p > 0 ? C.accent : C.panel} stroke={p > 0 ? C.accent : C.lineStrong} strokeWidth={2} />
    <path d="M13 22.5 L19.5 29 L31 16" fill="none" stroke="#fff" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
  </svg>
);

const Link = ({ d, p, color = C.accent }: { d: string; p: number; color?: string }) => (
  <>
    <path d={d} fill="none" stroke={C.lineStrong} strokeWidth={3} strokeDasharray="4 8" />
    <path d={d} fill="none" stroke={color} strokeWidth={4} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
  </>
);

export const Plataforma = ({ at }: SceneProps) => {
  const f = useCurrentFrame();
  const hub = prog(f, 4, 14);
  const L = HUB.x - HUB.s / 2;
  const R = HUB.x + HUB.s / 2;
  return (
    <AbsoluteFill>
      <div style={{ ...rise(f, 0, 16, 10), position: "absolute", left: 140, top: 110, fontFamily: DISPLAY, fontSize: 52, fontWeight: 700, letterSpacing: -1.5, color: C.navy }}>
        Central de Mobilidade
      </div>

      <svg width={1920} height={1080} style={{ position: "absolute" }}>
        {SOURCES.map(([id, , y]) => (
          <Link key={id} d={`M 560 ${y} C 680 ${y}, ${L - 120} ${HUB.y}, ${L} ${HUB.y}`} p={prog(f, at(id), 14)} />
        ))}
        {STEPS.map(([id, , , y]) => (
          <Link key={id} d={`M ${R} ${HUB.y} C ${R + 110} ${HUB.y}, 1180 ${y}, 1300 ${y}`} p={prog(f, at(id) - 4, 10)} />
        ))}
      </svg>

      {SOURCES.map(([id, label, y]) => (
        <div key={id} style={{ ...rise(f, at(id), 14), position: "absolute", left: 140, top: y - 32, width: 420, height: 64, display: "flex", alignItems: "center", gap: 14, fontSize: 30, fontWeight: 500, padding: "0 24px", borderRadius: 16, border: `2px solid ${C.line}`, background: C.panel, boxSizing: "border-box" }}>
          <span style={{ width: 12, height: 12, borderRadius: 6, background: C.accent }} />{label}
        </div>
      ))}

      {/* the hub: Urca's engine + agents */}
      <div style={{ position: "absolute", left: L, top: HUB.y - HUB.s / 2, width: HUB.s, height: HUB.s, borderRadius: 56, opacity: hub, transform: `scale(${0.8 + 0.2 * hub})`,
        background: "linear-gradient(180deg, #52a0ff -40%, #0e7aff 60%)", boxShadow: `0 30px 70px rgba(14,122,255,${0.35 * hub}), 0 0 0 ${10 + 6 * Math.sin(f / 10)}px rgba(14,122,255,0.10)`,
        display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Logo at={10} width={150} waves="#ffffff" symbolOnly />
      </div>
      <div style={{ ...rise(f, 12), position: "absolute", left: HUB.x - 200, top: HUB.y + HUB.s / 2 + 22, width: 400, textAlign: "center", fontSize: 26, color: C.muted, fontWeight: 500 }}>
        motor + agentes
      </div>

      {STEPS.map(([id, label, sub, y]) => {
        const p = prog(f, at(id), 9);
        return (
          <div key={id} style={{ position: "absolute", left: 1300, top: y - 48, width: 480, height: 96, boxSizing: "border-box", display: "flex", alignItems: "center", gap: 22, padding: "0 26px",
            borderRadius: 20, border: `2px solid ${p > 0.5 ? C.accent : C.line}`, background: p > 0.5 ? C.azul50 : C.bg, opacity: 0.4 + 0.6 * p, transform: `translateX(${(1 - p) * 16}px)` }}>
            <Check p={prog(f, at(id) + 3, 8)} />
            <div>
              <div style={{ fontFamily: DISPLAY, fontSize: 40, fontWeight: 700, letterSpacing: -1, color: C.navy }}>{label}</div>
              <div style={{ fontSize: 22, color: C.muted }}>{sub}</div>
            </div>
          </div>
        );
      })}

    </AbsoluteFill>
  );
};

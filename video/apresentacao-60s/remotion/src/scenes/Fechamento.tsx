import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import { C, DISPLAY, prog, rise } from "../cues";
import type { SceneProps } from "../Film";
import { Logo } from "../Logo";
import { LOGO } from "../logoPaths";

const VERBS = [
  ["fe.v1", "Prever"],
  ["fe.v2", "Detectar"],
  ["fe.v3", "Investigar"],
  ["fe.v4", "Decidir"],
  ["fe.v5", "Avisar"],
] as const;

export const Fechamento = ({ at }: SceneProps) => {
  const f = useCurrentFrame();
  // brand-blue disc grows from the centre on "Urca" and becomes the end card
  const flood = interpolate(f, [at("fe.brand") - 4, at("fe.brand") + 14], [0, 1], { easing: Easing.inOut(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const tag = prog(f, at("fe.tag"), 10);
  const ponto = prog(f, at("fe.ponto"), 10);
  const drift = f * 0.6;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <div style={{ display: "flex", gap: 40, alignItems: "center", transform: `scale(${1 - 0.1 * flood})` }}>
        {VERBS.map(([id, w], i) => {
          const p = prog(f, at(id), 8);
          return (
            <div key={id} style={{ display: "flex", alignItems: "center", gap: 40 }}>
              {i > 0 ? <span style={{ ...rise(f, at(id), 0, 6), width: 12, height: 12, borderRadius: 6, background: C.accent }} /> : null}
              <span style={{ opacity: 0.12 + 0.88 * p, transform: `translateY(${(1 - p) * 14}px) scale(${0.96 + 0.04 * p})`, fontFamily: DISPLAY, fontSize: 70, fontWeight: 700, letterSpacing: -2, color: id === "fe.v4" ? C.accent : C.navy }}>{w}</span>
            </div>
          );
        })}
      </div>

      <AbsoluteFill style={{ background: C.accent, clipPath: `circle(${flood * 75}% at 50% 50%)`, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        <svg width={2800} height={1800} viewBox="0 0 500 321" style={{ position: "absolute", left: -700 + drift, top: -300, opacity: 0.08 }}>
          <path d={LOGO.waveTop} fill="#fff" />
          <path d={LOGO.waveBottom} fill="#fff" />
        </svg>
        <div style={{ marginTop: -60 }}>
          <Logo at={at("fe.brand") + 2} width={760} waves="#ffffff" letters="#ffffff" />
        </div>
        <div style={{ opacity: tag, transform: `translateY(${(1 - tag) * 16}px)`, fontFamily: DISPLAY, fontSize: 48, fontWeight: 600, letterSpacing: -1, color: "#fff", marginTop: 54 }}>Informação que muda a viagem.</div>
        <div style={{ opacity: ponto, transform: `translateY(${(1 - ponto) * 16}px)`, fontSize: 38, fontWeight: 500, color: "rgba(255,255,255,0.78)", marginTop: 10 }}>No ponto certo, na hora certa.</div>
        <div style={{ ...rise(f, at("fe.brand") + 20), position: "absolute", bottom: 64, fontSize: 24, color: "rgba(255,255,255,0.75)", letterSpacing: 0.3 }}>
          Builders Day Rio · 28/11/2026 · Trilha Prefeitura do Rio · Monitor Inteligente da Mobilidade
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

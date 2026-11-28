import { AbsoluteFill, useCurrentFrame } from "remotion";
import { C, DISPLAY, prog, rise } from "../cues";
import type { SceneProps } from "../Film";
import { Logo } from "../Logo";
import { LOGO } from "../logoPaths";

const VALUES = [
  ["mk.seg", "segurança"],
  ["mk.c1", "clareza"],
  ["mk.c2", "cuidado"],
  ["mk.c3", "orientação"],
] as const;

// Navy brand moment (the landing page's ground): the logo assembles on "Urca".
export const Marca = ({ at }: SceneProps) => {
  const f = useCurrentFrame();
  const drift = (f / 30) * 18;
  return (
    <AbsoluteFill style={{ background: C.navy, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      {/* oversized waves drifting behind, so the hold never freezes */}
      <svg width={2600} height={1700} viewBox="0 0 500 321" style={{ position: "absolute", left: -500 - drift, top: -140, opacity: 0.07 }}>
        <path d={LOGO.waveTop} fill="#fff" />
        <path d={LOGO.waveBottom} fill="#fff" />
      </svg>
      <div style={{ transform: `scale(${1 + 0.04 * prog(f, at("mk.urca"), 40)})` }}>
        <Logo at={at("mk.urca") - 6} width={900} letters="#ffffff" />
      </div>
      <div style={{ ...rise(f, at("mk.rio")), fontFamily: DISPLAY, fontSize: 36, color: "rgba(255,255,255,0.7)", marginTop: 40 }}>nome de um bairro do Rio</div>
      <div style={{ display: "flex", gap: 18, marginTop: 44 }}>
        {VALUES.map(([id, label]) => (
          <div key={id} style={{ ...rise(f, at(id), 14), fontSize: 36, fontWeight: 600, color: "#fff", padding: "14px 30px", borderRadius: 999, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.16)" }}>
            {label}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

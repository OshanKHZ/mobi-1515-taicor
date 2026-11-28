import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { C, DISPLAY, EASE, prog, rise } from "../cues";
import { Logo } from "../Logo";
import type { SceneProps } from "../Film";

// Real packages/web captures (1600x900 CSS px at 2x). Button box from capture/rects.json.
const W = 1180; // card width
const H = 664; // visible card height
const X0 = 530; // crop: the conversation column of the 1600px screen
const K = W / 880; // keeps the app's "Dados de demonstração" badge inside the crop
const APPROVE = { x: 587.06, y: 717.25, w: 130.08, h: 24 };
const GAP = 725; // s, demo.json 371-malafaia gap_seconds
const MEDIAN = 296; // s, median_seconds

const Shot = ({ src, opacity }: { src: string; opacity: number }) => (
  <Img src={staticFile(`shots/${src}.png`)} style={{ position: "absolute", left: -X0 * K, top: 0, width: 1600 * K, height: 900 * K, opacity }} />
);

export const Caso1 = ({ at }: SceneProps) => {
  const f = useCurrentFrame();
  const draft = prog(f, at("c1.investigate"), 10);
  const approved = prog(f, at("c1.approve") + 6, 8);
  const ring = interpolate(f, [at("c1.approve"), at("c1.approve") + 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE });
  const phone = prog(f, at("c1.stop"), 12);
  const pan = (prog(f, at("c1.investigate"), 20) * 320 - prog(f, at("c1.approve") + 6, 16) * 170) * K;
  // punch in on the approve button for the human decision beat
  const punch = 1 + 0.35 * (prog(f, at("c1.approve") - 18, 14) - prog(f, at("c1.approve") + 14, 14)); // scroll down to the draft and the approve button
  const gapP = prog(f, at("c1.gap"), 14);
  const medP = prog(f, at("c1.median"), 14);
  const count = Math.round(GAP * gapP);
  // UI card floats in tilted, then flattens (reference-style camera move)
  const tilt = prog(f, 0, 24);

  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: 80, top: 186, width: W, height: H + 44, borderRadius: 18, overflow: "hidden", boxShadow: "0 40px 90px rgba(11,27,51,0.16), 0 0 0 1px rgba(0,0,0,0.06)", background: C.bg,
        transform: `perspective(2200px) rotateY(${(1 - tilt) * 14}deg) rotateX(${(1 - tilt) * 6}deg) translateY(${(1 - tilt) * 40}px)`, opacity: 0.4 + 0.6 * tilt }}>
        <div style={{ height: 44, background: C.panel, borderBottom: `1px solid ${C.line}`, display: "flex", alignItems: "center", gap: 8, padding: "0 18px" }}>
          {[0, 1, 2].map((i) => <span key={i} style={{ width: 12, height: 12, borderRadius: 6, background: C.lineStrong }} />)}
          <span style={{ marginLeft: 14, display: "flex" }}><Logo at={-100} width={70} /></span>
          <span style={{ marginLeft: 8, fontSize: 17, color: C.muted }}>Central · Para decidir · 371 Malafaia</span>
        </div>
        <div style={{ position: "relative", width: W, height: H, overflow: "hidden" }}><div style={{ position: "absolute", inset: 0, transform: `scale(${punch}) translateY(${-pan}px)`, transformOrigin: `${(APPROVE.x - X0) * K}px ${APPROVE.y * K - 320 * K + 40}px` }}>
          <Shot src="case-investigating" opacity={1} />
          <Shot src="case-draft" opacity={draft} />
          <Shot src="case-approved" opacity={approved} />
          <div style={{
            position: "absolute",
            left: (APPROVE.x - X0) * K - 8, top: APPROVE.y * K - 8, width: APPROVE.w * K + 16, height: APPROVE.h * K + 16,
            borderRadius: 12, border: `4px solid ${C.accent}`, boxShadow: `0 0 0 ${ring * 20}px rgba(14,122,255,${0.25 * (1 - ring)})`,
            opacity: ring > 0 && ring < 1 ? 1 - ring : 0, transform: `scale(${1 + ring * 0.5})`,
          }} />
        </div></div>
      </div>

      {/* Right column: the numbers, then the passenger's phone. */}
      <div style={{ position: "absolute", left: 1320, top: 190, width: 520, opacity: 1 - prog(f, at("c1.stop") - 6, 6) }}>
        <div style={{ ...rise(f, at("c1.case")), fontSize: 26, color: C.muted, fontWeight: 500 }}>Linha 371 · Malafaia</div>
        <div style={{ ...rise(f, at("c1.case") + 2), fontSize: 26, color: C.muted }}>sentido Praça da República · 10h56</div>

        <div style={{ ...rise(f, at("c1.gap")), marginTop: 54 }}>
          <div style={{ fontFamily: DISPLAY, fontSize: 100, fontWeight: 700, letterSpacing: -4, lineHeight: 1, color: C.navy }}>
            {Math.floor(count / 60)}min{String(count % 60).padStart(2, "0")}s
          </div>
          <div style={{ fontSize: 28, color: C.warn, fontWeight: 600, marginTop: 8 }}>sem passar</div>
          <div style={{ height: 18, borderRadius: 9, background: C.amber, width: 500 * gapP, marginTop: 18 }} />
        </div>

        <div style={{ ...rise(f, at("c1.median")), marginTop: 48 }}>
          <div style={{ fontFamily: DISPLAY, fontSize: 56, fontWeight: 700, letterSpacing: -2, color: C.muted }}>4min56s</div>
          <div style={{ fontSize: 26, color: C.muted, marginTop: 4 }}>mediana recente</div>
          <div style={{ height: 18, borderRadius: 9, background: C.faint, width: (500 * MEDIAN / GAP) * medP, marginTop: 16 }} />
        </div>
      </div>

      <div style={{
        position: "absolute", left: 1360, top: 70, width: 470, height: 940, borderRadius: 60, background: "#111", padding: 12,
        opacity: phone, transform: `translateY(${(1 - phone) * 160}px) rotate(${(1 - phone) * 4}deg)`, boxShadow: "0 40px 90px rgba(0,0,0,0.25)",
      }}>
        <div style={{ width: "100%", height: "100%", borderRadius: 44, overflow: "hidden", background: C.bg }}>
          <Img src={staticFile("shots/stop-mobile.png")} style={{ width: 446, display: "block", marginTop: 20 }} />
        </div>
      </div>
    </AbsoluteFill>
  );
};

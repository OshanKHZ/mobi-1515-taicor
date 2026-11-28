import { Easing, interpolate } from "remotion";

export const FPS = 30;

export type Scene = { id: string; start: number; end: number; first: number; last: number };
export type Word = { t: string; start: number; end: number; scene: string };
export type Cues = { duration: number; scenes: Scene[]; words: Word[] };
export type EventDef = { id: string; scene: string; word: string; nth?: number; sfx?: string };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

// Absolute film time (s) of every event, from the word it is pinned to. Throws on a
// missing word: timings come from the aligned VO only, never typed by hand.
export function resolveEvents(cues: Cues, defs: EventDef[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const d of defs) {
    const hits = cues.words.filter((w) => w.scene === d.scene && norm(w.t) === norm(d.word));
    const hit = hits[d.nth ?? 0];
    if (!hit) throw new Error(`event ${d.id}: word "${d.word}" not found in scene ${d.scene}`);
    out[d.id] = hit.start;
  }
  return out;
}

export const EASE = Easing.bezier(0.4, 0, 0.2, 1);

// 0..1 progress of a reveal that starts at `startFrame` and lasts `dur` frames (~280ms).
export const prog = (frame: number, startFrame: number, dur = 9) =>
  interpolate(frame, [startFrame, startFrame + dur], [0, 1], { easing: EASE, extrapolateLeft: "clamp", extrapolateRight: "clamp" });

// Fade + slide-up style for an element revealed at `startFrame`.
export const rise = (frame: number, startFrame: number, dy = 18, dur = 9) => {
  const p = prog(frame, startFrame, dur);
  return { opacity: p, transform: `translateY(${(1 - p) * dy}px)` };
};

export const DISPLAY = "Jakarta, Inter, sans-serif";

// Tokens from packages/web/src/index.css (PR #32 design).
export const C = {
  bg: "#ffffff",
  panel: "#fafafa",
  line: "#f0f0f0",
  lineStrong: "#e8e8e8",
  text: "#0a0a0a",
  navy: "#0B1B33",
  muted: "#6b6b6f",
  faint: "#8f8f94",
  ghost: "#d6d6db",
  accent: "#0e7aff",
  azul700: "#0b5fd0",
  azul50: "#e7f2ff",
  azul100: "#cfe4ff",
  ok: "#2fa862",
  warnBg: "#fff8eb",
  warn: "#93370d",
  amber: "#e8a23b",
  risk: "#d4513b",
};

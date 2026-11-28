import type { CSSProperties } from "react";
import type { TourSide, TourStep } from "../steps";

interface TourCardProps {
  step: TourStep;
  index: number;
  total: number;
  anchor: DOMRect | null;
  onPrev: () => void;
  onNext: () => void;
  onSkip: () => void;
}

function cardStyle(anchor: DOMRect | null, side: TourSide): CSSProperties {
  if (!anchor) {
    return { position: "fixed", left: "50%", top: "50%", transform: "translate(-50%, -50%)" };
  }
  const gap = 12;
  const width = 320;
  const style: CSSProperties = { position: "fixed", width, zIndex: 61 };
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  if (side === "right") {
    style.left = Math.min(anchor.right + gap, vw - width - 16);
    style.top = Math.max(16, Math.min(anchor.top, vh - 220));
  } else if (side === "left") {
    style.left = Math.max(16, anchor.left - width - gap);
    style.top = Math.max(16, Math.min(anchor.top, vh - 220));
  } else if (side === "top") {
    style.left = Math.max(16, Math.min(anchor.left, vw - width - 16));
    style.top = Math.max(16, anchor.top - gap - 180);
  } else {
    style.left = Math.max(16, Math.min(anchor.left, vw - width - 16));
    style.top = Math.min(anchor.bottom + gap, vh - 220);
  }
  return style;
}

export function TourCard({ step, index, total, anchor, onPrev, onNext, onSkip }: TourCardProps) {
  const last = index >= total - 1;
  return (
    <div
      className="tour-card"
      style={cardStyle(anchor, step.side)}
      role="dialog"
      aria-labelledby="tour-step-title"
      aria-describedby="tour-step-body"
    >
      <div className="tour-card-progress" aria-hidden="true">
        <span>
          {index + 1} / {total}
        </span>
        <div className="tour-card-bar">
          <i style={{ width: `${((index + 1) / total) * 100}%` }} />
        </div>
      </div>
      <h3 id="tour-step-title">{step.title}</h3>
      <p id="tour-step-body">{step.body}</p>
      <div className="tour-card-actions">
        <button type="button" className="btn tour-skip" onClick={onSkip}>
          Pular
        </button>
        <div className="tour-card-nav">
          <button type="button" className="btn" onClick={onPrev} disabled={index === 0}>
            Voltar
          </button>
          <button type="button" className="btn primary" onClick={onNext}>
            {last ? "Concluir" : "Próximo"}
          </button>
        </div>
      </div>
    </div>
  );
}

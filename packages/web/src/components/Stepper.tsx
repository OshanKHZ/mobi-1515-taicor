import { STEPS } from "../state";
import { Icon } from "./Icon";

const ICONS = ["pulse", "search", "check", "pin"];

// Trilha de etapas do caso: Vigia, Investigador, Revisor e a decisão humana.
export function Stepper({ done }: { done: number }) {
  return (
    <div className="stepper" role="img" aria-label={`Etapa ${done} de ${STEPS.length}: ${STEPS[Math.min(done, STEPS.length) - 1]}`}>
      {STEPS.map((s, i) => (
        <span key={s} className={"step" + (i < done ? " on" : "")} title={s}>
          {i > 0 ? <i className={i < done ? "on" : ""} /> : null}
          <b><Icon name={ICONS[i]} size={10} stroke={2.4} /></b>
        </span>
      ))}
    </div>
  );
}

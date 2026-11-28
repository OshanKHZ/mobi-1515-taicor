import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { listAlerts } from "../api/client";
import type { Alert } from "../api/types";
import { Icon } from "../components/Icon";
import { Shell } from "../components/Shell";
import { Stepper } from "../components/Stepper";
import { statusOf, stepsDone } from "../state";
import { minutes } from "../format";

type Tab = "all" | "pending" | "done";
type Sort = "grave" | "recente" | "linha";
const SORTS: { id: Sort; label: string }[] = [
  { id: "grave", label: "Mais grave" },
  { id: "recente", label: "Mais recente" },
  { id: "linha", label: "Linha" },
];
// Gravidade = quantas vezes o intervalo passou do normal.
const ratio = (a: Alert) => a.gap_seconds / a.median_seconds;
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "all", label: "Todos", icon: "doc" },
  { id: "pending", label: "Pendentes", icon: "warn" },
  { id: "done", label: "Decididos", icon: "check" },
];

export function Cases() {
  const [alerts, setAlerts] = useState<Alert[] | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("grave");
  useEffect(() => { listAlerts().then(setAlerts).catch((e) => setError(String(e.message ?? e))); }, []);
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (alerts ?? [])
      .filter((a) => tab === "all" || (tab === "pending" ? a.status === "pending" : a.status !== "pending"))
      .filter((a) => !t || `${a.line} ${a.stop_name} ${a.direction}`.toLowerCase().includes(t))
      .sort((a, b) =>
        sort === "recente" ? b.replay_time.localeCompare(a.replay_time)
        : sort === "linha" ? a.line.localeCompare(b.line, "pt-BR", { numeric: true })
        : ratio(b) - ratio(a));
  }, [alerts, tab, q, sort]);
  const pending = (alerts ?? []).filter((a) => a.status === "pending").length;
  return (
    <Shell title="Casos" pending={pending}>
      <div className="page"><div className="col wide">
        <h1 className="h1">Casos</h1>
        <div className="tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={"tab" + (tab === t.id ? " on" : "")} onClick={() => setTab(t.id)}>
              <Icon name={t.icon} size={13} />{t.label}
            </button>
          ))}
        </div>
        <div className="filters">
          <label className="field"><Icon name="search" size={13} stroke={2.2} /><span className="sr">Buscar</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar linha, ponto ou sentido" /></label>
          <div className="seg" role="group" aria-label="Ordenar">
            {SORTS.map((o) => <button key={o.id} aria-pressed={sort === o.id} className={sort === o.id ? "on" : ""} onClick={() => setSort(o.id)}>{o.label}</button>)}
          </div>
          <span className="filters-info"><Icon name="play" size={11} />Replay de sábado · {rows.length} {rows.length === 1 ? "caso" : "casos"}</span>
        </div>
        {error ? <p className="empty">Não foi possível carregar. {error}</p> : null}
        {!alerts && !error ? [0, 1, 2, 3].map((i) => <div key={i} className="skel skel-row" aria-hidden="true" />) : null}
        {alerts && !rows.length && !error ? <p className="empty">Nenhum caso com esse filtro.</p> : null}
        {rows.length ? (
          <div className="table-wrap"><table className="grid">
            <thead><tr><th>Linha</th><th>Etapas</th><th>Situação</th><th>Sem passar</th><th>Normal</th><th>Ponto</th><th>Sentido</th><th>Replay</th><th><span className="sr">Abrir</span></th></tr></thead>
            <tbody>
              {rows.map((a) => {
                const st = statusOf(a);
                return (
                  <tr key={a.id}>
                    <td><strong>{a.line}</strong></td>
                    <td><Stepper done={stepsDone(a)} /></td>
                    <td><span className={"pill-s " + st.tone}><i />{st.label}</span></td>
                    <td>{minutes(a.gap_seconds)}</td>
                    <td style={{ color: "var(--muted)" }}>{minutes(a.median_seconds)}</td>
                    <td>{a.stop_name}</td>
                    <td style={{ color: "var(--muted)" }}>{a.direction}</td>
                    <td style={{ color: "var(--muted)" }}>{a.replay_time.slice(0, 5)}</td>
                    <td><Link to={`/caso/${a.id}`} className="btn" style={{ display: "inline-flex", alignItems: "center" }}>Abrir</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        ) : null}
      </div></div>
    </Shell>
  );
}

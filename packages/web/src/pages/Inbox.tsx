import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listAlerts } from "../api/client";
import type { Alert } from "../api/types";
import { Shell } from "../components/Shell";
import { minutes } from "../format";
import { severity } from "../state";

export function Inbox() {
  const [alerts, setAlerts] = useState<Alert[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { listAlerts().then(setAlerts).catch((e) => setError(String(e.message ?? e))); }, []);
  // Mais grave primeiro: quanto o intervalo passou do normal.
  const pending = (alerts ?? []).filter((a) => a.status === "pending").sort((a, b) => severity(b) - severity(a));
  return (
    <Shell title="Para decidir" pending={pending.length}>
      <div className="page"><div className="col">
        <h1 className="h1">Para decidir</h1>
        <p className="sub">Casos abertos pelo Vigia, do mais grave para o menos grave.</p>
        {error ? <p className="empty">Não foi possível carregar. {error}</p> : null}
        {!alerts && !error ? [0, 1, 2].map((i) => <div key={i} className="skel skel-row" aria-hidden="true" />) : null}
        {alerts && !pending.length && !error ? <p className="empty">Nenhum caso esperando decisão.</p> : null}
        {pending.map((a) => (
          <Link key={a.id} to={`/caso/${a.id}`} className="row">
            <span className="badge">{a.line}</span>
            <span className="row-main">
              {a.gap_seconds != null && a.median_seconds != null ? (
                <>Intervalo fora do normal no {a.stop_name}
                <small>{minutes(a.gap_seconds)} sem passar · normal {minutes(a.median_seconds)} · sentido {a.direction}</small></>
              ) : (
                <>Conexão em risco no {a.stop_name}<small>Esperar ou seguir viagem · sentido {a.direction}</small></>
              )}
            </span>
            <span style={{ color: "var(--faint)", fontSize: 12 }}>{a.replay_time.slice(0, 5)}</span>
          </Link>
        ))}
      </div></div>
    </Shell>
  );
}

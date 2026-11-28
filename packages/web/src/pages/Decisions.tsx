import { useEffect, useState } from "react";
import { listAlerts } from "../api/client";
import type { Alert } from "../api/types";
import { Shell } from "../components/Shell";

export function Decisions() {
  const [alerts, setAlerts] = useState<Alert[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { listAlerts().then(setAlerts).catch((e) => setError(String(e.message ?? e))); }, []);
  const done = (alerts ?? []).filter((a) => a.status !== "pending");
  const pending = (alerts ?? []).filter((a) => a.status === "pending").length;
  return (
    <Shell title="Decisões" pending={pending}>
      <div className="page"><div className="col" style={{ maxWidth: 920 }}>
        <h1 className="h1">Decisões</h1>
        <p className="sub">O que a equipe sugeriu e o que você decidiu.</p>
        {error ? <p className="empty">Não foi possível carregar. {error}</p> : null}
        {!alerts && !error ? [0, 1].map((i) => <div key={i} className="skel skel-row" aria-hidden="true" />) : null}
        {alerts && !done.length && !error ? <p className="empty">Nenhuma decisão registrada ainda.</p> : null}
        {done.length ? (
          <div className="table-wrap"><table>
            <thead><tr><th>Replay</th><th>Caso</th><th>Decisão</th><th>Texto publicado</th></tr></thead>
            <tbody>
              {done.map((a) => (
                <tr key={a.id}>
                  <td style={{ color: "var(--muted)" }}>{a.replay_time.slice(0, 5)}</td>
                  <td><strong style={{ fontWeight: 500 }}>{a.line}</strong> · {a.stop_name}</td>
                  <td><span className={"tag " + (a.status === "approved" ? "blue" : "red")}>{a.status === "approved" ? "Aprovado" : "Rejeitado"}</span></td>
                  <td style={{ color: "var(--text-2)" }}>{a.message ?? "Sem aviso"}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        ) : null}
      </div></div>
    </Shell>
  );
}

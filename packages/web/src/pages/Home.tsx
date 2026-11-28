import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { listAlerts } from "../api/client";
import type { Alert } from "../api/types";
import { Composer } from "../components/Composer";
import { Icon } from "../components/Icon";
import { Shell } from "../components/Shell";
import symbol from "../assets/urca-symbol-azul.svg";

export function Home() {
  const [alerts, setAlerts] = useState<Alert[] | null>(null);
  const [error, setError] = useState("");
  const go = useNavigate();
  useEffect(() => { listAlerts().then(setAlerts).catch((e) => setError(String(e.message ?? e))); }, []);
  const pending = (alerts ?? []).filter((a) => a.status === "pending");
  return (
    <Shell title="Central" pending={pending.length}>
      <div className="home">
        <div className="col home-inner">
          <div className="mascot"><img src={symbol} alt="" /></div>
          <h1>O que você quer conferir agora?</h1>
          <Composer
            placeholder="Digite o número de uma linha para abrir o caso dela"
            onSend={(t) => {
              const hit = (alerts ?? []).find((a) => t.includes(a.line));
              go(hit ? `/caso/${hit.id}` : "/decidir");
            }}
          />
          <div>
            <div className="hint">Sugestões para agora</div>
            {error ? <p className="empty">Não foi possível carregar os casos. {error}</p> : null}
            {!alerts && !error ? [0, 1, 2, 3].map((i) => <div key={i} className="skel skel-sug" aria-hidden="true" />) : null}
            {pending.map((a) => (
              <Link key={a.id} to={`/caso/${a.id}`} className="rec">
                <Icon name="warn" />Investigar o intervalo da <span className="kbd">{a.line}</span> no {a.stop_name}
              </Link>
            ))}
            <Link to="/decisoes" className="rec"><Icon name="doc" />Ver as decisões já registradas</Link>
          </div>
        </div>
      </div>
    </Shell>
  );
}

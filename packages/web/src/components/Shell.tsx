import type { ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { USING_MOCK } from "../api/client";
import type { AgentName } from "../api/types";
import { setTheme, useTheme } from "../theme";
import symbol from "../assets/urca-symbol-azul.svg";
import { Icon } from "./Icon";

const AGENTS: { id: AgentName; label: string }[] = [
  { id: "vigia", label: "Vigia" },
  { id: "investigador", label: "Investigador" },
  { id: "revisor", label: "Revisor" },
  { id: "supervisor", label: "Supervisor" },
];

// O ícone do título segue o item do menu da rota atual.
function crumbIcon(path: string) {
  if (path.startsWith("/decidir")) return "inbox";
  if (path.startsWith("/mapa")) return "map";
  if (path.startsWith("/casos")) return "doc";
  if (path.startsWith("/decisoes")) return "check";
  if (path.startsWith("/ponto")) return "pin";
  return "chat";
}

export function Shell({ title, pending, busy, children }: { title: string; pending?: number; busy?: AgentName | null; children: ReactNode }) {
  const item = ({ isActive }: { isActive: boolean }) => "nav" + (isActive ? " active" : "");
  const theme = useTheme();
  const path = useLocation().pathname;
  const inCase = path.startsWith("/caso/");
  return (
    <div className="app">
      <nav className="side" aria-label="Navegação">
        <div className="side-top">
          <Link to="/" className="brand" title="Página de apresentação">
            <img src={symbol} alt="" /><span>urca</span>
          </Link>
          <label className="search">
            <Icon name="search" size={13} stroke={2.2} />
            <span className="sr">Buscar linha ou ponto</span>
            <input placeholder="Buscar linha ou ponto" />
            <span className="kbd">⌘</span><span className="kbd">K</span>
          </label>
          <NavLink to="/central" end className={(s) => item({ isActive: s.isActive || inCase })}><Icon name="chat" />Central</NavLink>
          <NavLink to="/decidir" className={item}><Icon name="inbox" />Para decidir{pending ? <span className="count">{pending}</span> : null}</NavLink>
          <div className="sep" />
          <NavLink to="/mapa" className={item}><Icon name="map" />Mapa</NavLink>
          <NavLink to="/casos" className={item}><Icon name="doc" />Casos</NavLink>
          <NavLink to="/decisoes" className={item}><Icon name="check" />Decisões</NavLink>
          <NavLink to="/ponto/3053O00008C0" className={item}><Icon name="pin" />Consulta do passageiro</NavLink>
          <div className="side-label">Agentes</div>
          {AGENTS.map((a) => (
            <div className="agent" key={a.id}>
              <span className={"dot" + (busy === a.id ? " busy" : a.id === "vigia" ? " on" : "")} />
              {a.label}
            </div>
          ))}
        </div>
        <div className="side-bottom">
          <div className="nav"><Icon name="usage" />Uso</div>
          <div className="nav"><Icon name="settings" />Configurações</div>
        </div>
        <div className="fontes" aria-label="Fontes de dados">
          <div className="fontes-topo"><span>Fontes de dados</span><span>SMTR</span></div>
          <div className="fonte"><i className={USING_MOCK ? "em-replay" : "vivo"} /><span>GPS dos ônibus</span><small>{USING_MOCK ? "Replay" : "Ao vivo"}</small></div>
          <div className="fonte"><i className="vivo" /><span>GTFS planejado</span><small>Carregado</small></div>
        </div>
      </nav>
      <div className="main">
        <header className="topbar">
          <div className="crumb"><Icon name={crumbIcon(path)} size={13} />{title}</div>
          <div className="top-actions">
            {USING_MOCK ? <span className="demo" title="A interface está usando dados de demonstração, sem a API">Dados de demonstração</span> : null}
            <span className="status"><i />Replay</span>
            <button className="icon-btn" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? "Usar tema claro" : "Usar tema escuro"}><Icon name={theme === "dark" ? "sun" : "moon"} size={12} /></button>
            <Link to="/central" className="btn" style={{ display: "inline-flex", alignItems: "center" }}>+ Novo caso</Link>
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}

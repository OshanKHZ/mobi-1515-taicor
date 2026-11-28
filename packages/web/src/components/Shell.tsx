import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, Navigate, NavLink, useLocation, useNavigate } from "react-router-dom";
import { listAlerts, resetDemo, USING_MOCK } from "../api/client";
import type { AgentName, Alert } from "../api/types";
import { investigatedCount } from "../state";
import { PAPEIS, sair, useSessao } from "../conta";
import { Avatar } from "./Avatar";
import { norm } from "../pedidos";
import { STOPS } from "../qr";
import { setTheme, useTheme } from "../theme";
import symbol from "../assets/urca-symbol-azul.svg";
import { Icon } from "./Icon";

const AGENTS: { id: AgentName; label: string; role: string; to: string }[] = [
  { id: "vigia", label: "Vigia", role: "Confere as linhas a cada ciclo e abre um caso quando o intervalo foge do normal", to: "/decidir" },
  { id: "investigador", label: "Investigador", role: "Consulta os dados para separar ônibus que faltou de falha de GPS", to: "/casos" },
  { id: "revisor", label: "Revisor", role: "Outro modelo relê as provas e escreve o aviso", to: "/casos" },
  { id: "supervisor", label: "Supervisor", role: "Decide se o caso vai para você ou é arquivado como falso alarme", to: "/decisoes" },
];

// Linha de status de cada agente, com os números da sessão.
function agentStatus(id: AgentName, busy: AgentName | null | undefined, alerts: Alert[]): { text: string; state: "busy" | "on" | "idle" } {
  if (busy === id) return { text: "trabalhando", state: "busy" };
  const open = alerts.filter((a) => a.status === "pending").length;
  const done = investigatedCount();
  const n = (k: number, um: string, varios: string) => `${k} ${k === 1 ? um : varios}`;
  if (id === "vigia") return { text: n(open, "aberto", "abertos"), state: "on" };
  if (!done) return { text: "livre", state: "idle" };
  if (id === "investigador") return { text: n(done, "investigado", "investigados"), state: "on" };
  if (id === "revisor") return { text: n(done, "revisado", "revisados"), state: "on" };
  return { text: n(done, "enviado a você", "enviados a você"), state: "on" };
}

const TELAS = [
  { to: "/central", icon: "chat", t: "Central" }, { to: "/decidir", icon: "inbox", t: "Para decidir" }, { to: "/mapa", icon: "map", t: "Mapa" },
  { to: "/casos", icon: "doc", t: "Casos" }, { to: "/decisoes", icon: "check", t: "Decisões" }, { to: "/qrcodes", icon: "qr", t: "QR Codes" },
  { to: "/pedidos", icon: "chat", t: "Pedidos dos passageiros" }, { to: "/trajeto", icon: "route", t: "Trajeto do passageiro" }, { to: "/equipe", icon: "user", t: "Equipe" },
  { to: "/uso", icon: "usage", t: "Uso" }, { to: "/configuracoes", icon: "settings", t: "Configurações" }, { to: "/perfil", icon: "user", t: "Meu perfil" },
];

// O ícone do título segue o item do menu da rota atual.
function crumbIcon(path: string) {
  if (path.startsWith("/decidir")) return "inbox";
  if (path.startsWith("/mapa")) return "map";
  if (path.startsWith("/casos")) return "doc";
  if (path.startsWith("/decisoes")) return "check";
  if (path.startsWith("/ponto")) return "pin";
  if (path.startsWith("/qrcodes")) return "qr";
  if (path.startsWith("/pedidos")) return "chat";
  if (path.startsWith("/uso")) return "usage";
  if (path.startsWith("/configuracoes")) return "settings";
  if (path.startsWith("/equipe")) return "user";
  if (path.startsWith("/perfil")) return "user";
  return "chat";
}

export function Shell({ title, pending, busy, children }: { title: string; pending?: number; busy?: AgentName | null; children: ReactNode }) {
  const item = ({ isActive }: { isActive: boolean }) => "nav" + (isActive ? " active" : "");
  const theme = useTheme();
  const [alerts, setAlerts] = useState<Alert[]>([]);
  useEffect(() => { listAlerts().then(setAlerts).catch(() => setAlerts([])); }, [busy, pending]);
  const path = useLocation().pathname;
  const inCase = path.startsWith("/caso/");
  const eu = useSessao();
  const [fontes, setFontes] = useState(false);
  const [menu, setMenu] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const buscaRef = useRef<HTMLInputElement>(null);
  const navegar = useNavigate();
  const ir = (to: string) => { setQ(""); buscaRef.current?.blur(); navegar(to); };
  // ⌘K / Ctrl+K foca a busca de qualquer tela da Central.
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); buscaRef.current?.focus(); buscaRef.current?.select(); } };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
  const res = useMemo(() => {
    const t = norm(q);
    if (!t) return [];
    const casos = alerts.filter((a) => norm(`${a.line} ${a.stop_name} ${a.direction}`).includes(t)).slice(0, 5)
      .map((a) => ({ to: `/caso/${a.id}`, icon: "warn", t: `Caso ${a.line} · ${a.stop_name}`, d: `sentido ${a.direction}` }));
    const pontos = STOPS.filter((p) => norm(`${p.name} ${p.id} ${p.lines.join(" ")}`).includes(t)).slice(0, 5)
      .map((p) => ({ to: `/ponto/${p.id}`, icon: "pin", t: p.name, d: `ponto ${p.id} · linhas ${p.lines.join(", ")}` }));
    const telas = TELAS.filter((x) => norm(x.t).includes(t)).map((x) => ({ ...x, d: "tela da Central" }));
    return [...casos, ...pontos, ...telas];
  }, [q, alerts]);
  if (!eu) return <Navigate to={`/login?next=${encodeURIComponent(path)}`} replace />;
  return (
    <div className="app">
      <nav className="side" aria-label="Navegação">
        <div className="side-top">
          <Link to="/" className="brand" title="Página de apresentação">
            <img src={symbol} alt="" /><span>urca</span>
          </Link>
          <div className="search-wrap">
            <label className="search">
              <Icon name="search" size={13} stroke={2.2} />
              <span className="sr">Buscar linha, ponto ou tela</span>
              <input ref={buscaRef} value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} placeholder="Buscar linha ou ponto"
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") { e.preventDefault(); setSel((x) => Math.min(x + 1, res.length - 1)); }
                  if (e.key === "ArrowUp") { e.preventDefault(); setSel((x) => Math.max(x - 1, 0)); }
                  if (e.key === "Enter" && res[sel]) { e.preventDefault(); ir(res[sel].to); }
                  if (e.key === "Escape") { setQ(""); buscaRef.current?.blur(); }
                }} />
              <span className="kbd">⌘</span><span className="kbd">K</span>
            </label>
            {q.trim() ? (
              <div className="search-res" role="listbox">
                {res.length ? res.map((r, i) => (
                  <button key={r.to + r.t} role="option" aria-selected={i === sel} className={i === sel ? "on" : ""} onMouseEnter={() => setSel(i)} onMouseDown={(e) => { e.preventDefault(); ir(r.to); }}>
                    <Icon name={r.icon} size={13} /><span><b>{r.t}</b><small>{r.d}</small></span>
                  </button>
                )) : <p className="empty">Nada encontrado para "{q}".</p>}
              </div>
            ) : null}
          </div>
          <NavLink id="tour-nav-central" to="/central" end className={(s) => item({ isActive: s.isActive || inCase })}><Icon name="chat" />Central</NavLink>
          <NavLink id="tour-nav-decidir" to="/decidir" className={item}><Icon name="inbox" />Para decidir{pending ? <span className="count">{pending}</span> : null}</NavLink>
          <div className="sep" />
          <NavLink id="tour-nav-mapa" to="/mapa" className={item}><Icon name="map" />Mapa</NavLink>
          <NavLink id="tour-nav-casos" to="/casos" className={item}><Icon name="doc" />Casos</NavLink>
          <NavLink id="tour-nav-decisoes" to="/decisoes" className={item}><Icon name="check" />Decisões</NavLink>
          <NavLink id="tour-nav-qrcodes" to="/qrcodes" className={item}><Icon name="qr" />QR Codes</NavLink>
          <NavLink id="tour-nav-pedidos" to="/pedidos" className={item}><Icon name="chat" />Pedidos dos passageiros</NavLink>
          <NavLink id="tour-nav-ponto" to="/ponto/3053O00008C0" className={item}><Icon name="pin" />Consulta do passageiro</NavLink>
          <div id="tour-agents">
            <div className="side-label">Agentes</div>
            {AGENTS.map((a) => {
              const st = agentStatus(a.id, busy, alerts);
              return (
                <Link to={a.to} className={"agent " + st.state} key={a.id} title={a.role}>
                  <span className={"dot" + (st.state === "busy" ? " busy" : st.state === "on" ? " on" : "")} />
                  {a.label}
                  <small>{st.text}</small>
                </Link>
              );
            })}
          </div>
        </div>
        <div className="side-bottom">
          <NavLink to="/equipe" className={item}><Icon name="user" />Equipe</NavLink>
          <NavLink to="/uso" className={item}><Icon name="usage" />Uso</NavLink>
          <NavLink to="/configuracoes" className={item}><Icon name="settings" />Configurações</NavLink>
          <div id="tour-user" className="eu-wrap">
            <button className="eu" onClick={() => setMenu((v) => !v)} aria-expanded={menu} aria-haspopup="menu">
              <Avatar nome={eu.nome} foto={eu.foto} />
              <span><b>{eu.nome}</b><small>{PAPEIS.find((p) => p.id === eu.papel)?.label}</small></span>
              <Icon name="up" size={11} stroke={2.4} />
            </button>
            {menu ? (
              <div className="eu-menu" role="menu" onMouseLeave={() => setMenu(false)}>
                <div className="eu-menu-topo"><Avatar nome={eu.nome} foto={eu.foto} size={34} /><span><b>{eu.nome}</b><small>{eu.email}</small></span></div>
                <Link role="menuitem" to="/perfil" onClick={() => setMenu(false)}><Icon name="user" size={13} />Meu perfil</Link>
                <Link role="menuitem" to="/equipe" onClick={() => setMenu(false)}><Icon name="inbox" size={13} />Equipe</Link>
                <button role="menuitem" className="sair" onClick={sair}><Icon name="right" size={13} />Sair</button>
              </div>
            ) : null}
          </div>
        </div>
      </nav>
      <div className="main">
        <header className="topbar">
          <div className="crumb"><Icon name={crumbIcon(path)} size={13} />{title}</div>
          <div className="top-actions">
            {USING_MOCK ? <span className="demo" title="A interface está usando dados de demonstração, sem a API">Dados de demonstração</span> : null}
            {USING_MOCK ? <button className="btn" onClick={resetDemo} title="Volta os casos para pendente e apaga pedidos, QR e acessos desta demonstração">Reiniciar demo</button> : null}
            <div className="fontes-top">
              <button className="status" onClick={() => setFontes((v) => !v)} aria-expanded={fontes} aria-label="Fontes de dados"><i className={USING_MOCK ? "em-replay" : ""} />Dados SMTR<Icon name="down" size={10} stroke={2.4} /></button>
              {fontes ? (
                <div className="fontes-pop" role="dialog" aria-label="Fontes de dados">
                  <div className="fonte"><i className={USING_MOCK ? "em-replay" : "vivo"} /><span>GPS dos ônibus</span><small>{USING_MOCK ? "Replay" : "Ao vivo"}</small></div>
                  <div className="fonte"><i className="vivo" /><span>GTFS planejado</span><small>Carregado</small></div>
                  <p>Prefeitura do Rio · SMTR</p>
                </div>
              ) : null}
            </div>
            <button className="icon-btn" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? "Usar tema claro" : "Usar tema escuro"}><Icon name={theme === "dark" ? "sun" : "moon"} size={12} /></button>
            <Link to="/central" className="btn" style={{ display: "inline-flex", alignItems: "center" }}>+ Novo caso</Link>
          </div>
        </header>
        <div key={path} className="pagina-in">{children}</div>
      </div>
    </div>
  );
}

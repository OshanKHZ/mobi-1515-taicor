import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { stopNotices } from "../api/client";
import type { Notice } from "../api/types";
import logo from "../assets/urca-logo-azul.svg";
import symbol from "../assets/urca-symbol-azul.svg";
import { BusQueue } from "../components/BusQueue";
import { StopChat } from "../components/StopChat";
import type { Approaching } from "../eta";
import { Icon } from "../components/Icon";
import { recordScan, STOPS } from "../qr";
import { useConfig } from "../conta";
import { LeitorPonto } from "../components/LeitorQR";
import { InstallBanner } from "../components/InstallBanner";
import { metros, nearestStops, usePosition } from "../geo";
import { dist } from "../eta";

// Busca de ponto por nome, código ou linha (entrada "Sou passageiro" e ponto inválido).
function BuscaPonto({ invalido }: { invalido?: string }) {
  const [q, setQ] = useState("");
  const t = q.trim().toLowerCase();
  const lista = STOPS.filter((s) => !t || `${s.name} ${s.id} ${s.lines.join(" ")}`.toLowerCase().includes(t)).slice(0, 12);
  const [scan, setScan] = useState(false);
  const gps = usePosition();
  const perto = gps.pos ? nearestStops(gps.pos) : [];
  return (
    <div className="stop-page pagina-in">
      <img src={logo} alt="Urca" style={{ height: 22, width: "auto", alignSelf: "flex-start" }} />
      <div>
        <h1>{invalido ? "Ponto não encontrado" : "Qual é o seu ponto?"}</h1>
        <p style={{ color: "var(--muted)", marginTop: 6 }}>{invalido ? `Não achamos o ponto "${invalido}". Busque pelo nome, código ou linha.` : "Busque pelo nome do ponto, o código da placa ou a linha. Ou aponte a câmera para o QR do abrigo."}</p>
      </div>
      <div className="ponto-acoes">
        <button className="ponto-bt" onClick={() => setScan(true)}><Icon name="qr" size={16} />Escanear QR</button>
        <button className="ponto-bt" onClick={gps.locate} disabled={gps.loading}><Icon name="pin" size={16} />{gps.loading ? "Localizando…" : "Perto de mim"}</button>
      </div>
      {gps.error ? <p className="ponto-erro" role="status">{gps.error}</p> : null}
      {perto.length ? (
        <div>
          <div className="ponto-sub">Mais perto de você</div>
          <ul className="busca-lista">
            {perto.map((s) => <li key={s.id}><Link to={`/ponto/${s.id}`}><Icon name="pin" size={14} /><span><b>{s.name}</b><small>{metros(s.meters)} · linhas {s.lines.join(", ")}</small></span></Link></li>)}
          </ul>
        </div>
      ) : null}
      <label className="field" style={{ minWidth: 0, height: 44 }}><Icon name="search" size={14} stroke={2.2} />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex.: Malafaia, 371, 3053O00008C0" style={{ fontSize: 15 }} /></label>
      <ul className="busca-lista">
        {lista.map((s) => <li key={s.id}><Link to={`/ponto/${s.id}`}><Icon name="pin" size={14} /><span><b>{s.name}</b><small>{s.id} · linhas {s.lines.join(", ")}</small></span></Link></li>)}
        {!lista.length ? <li className="empty">Nenhum ponto com esse nome.</li> : null}
      </ul>
      <Link className="traj-cta" to="/trajeto"><Icon name="route" size={14} />Ainda não está no ponto? Planeje seu trajeto</Link>
      <p className="q3d-note">Pontos das linhas monitoradas na demonstração, do GTFS da SMTR.</p>
      <InstallBanner />
      {scan ? <LeitorPonto onFechar={() => setScan(false)} /> : null}
    </div>
  );
}

// Página pública do ponto, aberta pelo QR code. Sem login.
export function Stop() {
  const { stopId = "" } = useParams();
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const [error, setError] = useState("");
  const [queue, setQueue] = useState<Approaching[]>([]);
  const [chat, setChat] = useState(false);
  const chatNoPonto = useConfig().chatNoPonto !== false;
  const [params] = useSearchParams();
  const qr = params.get("qr");
  // Conta um acesso por abertura quando a página veio de um QR code.
  useEffect(() => {
    if (!qr) return;
    const k = `urca.qr.seen.${qr}`;
    try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, "1"); } catch { /* sem armazenamento: conta assim mesmo */ }
    recordScan(qr);
  }, [qr]);
  useEffect(() => {
    let alive = true;
    const load = () => stopNotices(stopId).then((n) => alive && setNotices(n)).catch((e) => alive && setError(String(e.message ?? e)));
    load();
    const t = setInterval(load, 5000); // atualiza sozinha quando um aviso é aprovado
    return () => { alive = false; clearInterval(t); };
  }, [stopId]);
  const name = notices?.[0]?.stop_name ?? STOPS.find((s) => s.id === stopId)?.name;
  const ref = STOPS.find((s) => s.id === stopId);
  const gps = usePosition(true); // só lê se a permissão já foi dada: não pergunta nada aqui
  if (!stopId) return <BuscaPonto />;
  if (notices && !notices.length && !STOPS.some((x) => x.id === stopId)) return <BuscaPonto invalido={stopId} />;
  return (
    <div className="stop-page pagina-in">
      <img src={logo} alt="Urca" style={{ height: 22, width: "auto", alignSelf: "flex-start" }} />
      <div>
        <div style={{ color: "var(--muted)", fontSize: 13 }}>Você está no ponto</div>
        <h1>{name ?? stopId}</h1>
        {gps.pos && ref ? <div className="ponto-dist"><Icon name="pin" size={13} />Você está a {metros(dist(gps.pos, [ref.lat, ref.lon]))} deste ponto</div> : null}
      </div>
      {error ? <p style={{ color: "var(--muted)" }}>Não foi possível carregar os avisos. {error}</p> : null}
      {!notices && !error ? <div className="skel" style={{ height: 96, borderRadius: 16 }} aria-hidden="true" /> : null}
      {notices?.map((n, i) => (
        <section className="notice" key={i}>
          <b><Icon name="warn" />Aviso da Prefeitura · linha {n.line}</b>
          <p>{n.message}</p>
          <small>Sentido {n.direction} · desde {n.replay_time.slice(0, 5)}</small>
        </section>
      ))}
      {notices && !notices.length && !error ? <p style={{ color: "var(--muted)" }}>Nenhum aviso para este ponto agora.</p> : null}
      <BusQueue stopId={stopId} onQueue={setQueue} />
      <InstallBanner />
      {chatNoPonto ? <button className="chat-fab" onClick={() => setChat(true)} aria-label="Abrir Pergunte à Urca">
        <img src={symbol} alt="" /><span>Perguntar</span>
      </button> : null}
      {chat ? (
        <div className="chat-sheet" role="dialog" aria-modal="true" aria-label="Pergunte à Urca" onClick={() => setChat(false)}>
          <div className="chat-sheet-box" onClick={(e) => e.stopPropagation()}>
            <button className="chat-close" onClick={() => setChat(false)} aria-label="Fechar">×</button>
            <StopChat stopId={stopId} stopName={name ?? stopId} queue={queue} notices={notices ?? []} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

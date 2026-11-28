import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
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
  return (
    <div className="stop-page">
      <img src={logo} alt="Urca" style={{ height: 22, width: "auto", alignSelf: "flex-start" }} />
      <div>
        <div style={{ color: "var(--muted)", fontSize: 13 }}>Você está no ponto</div>
        <h1>{name ?? stopId}</h1>
      </div>
      {error ? <p style={{ color: "var(--muted)" }}>Não foi possível carregar os avisos. {error}</p> : null}
      {notices?.map((n, i) => (
        <section className="notice" key={i}>
          <b><Icon name="warn" />Aviso da Prefeitura · linha {n.line}</b>
          <p>{n.message}</p>
          <small>Sentido {n.direction} · desde {n.replay_time.slice(0, 5)}</small>
        </section>
      ))}
      {notices && !notices.length && !error ? <p style={{ color: "var(--muted)" }}>Nenhum aviso para este ponto agora.</p> : null}
      <BusQueue stopId={stopId} onQueue={setQueue} />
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

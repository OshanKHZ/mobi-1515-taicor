import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import QRCode from "qrcode";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { USING_MOCK } from "../api/client";
import { Icon } from "../components/Icon";
import { Shell } from "../components/Shell";
import { createCode, qrUrl, removeCode, setActive, STOPS, useQr, type QrCode, type Scan } from "../qr";
import { useTheme } from "../theme";

const token = import.meta.env.VITE_MAPBOX_TOKEN as string | undefined;
const DAY = 86400000;
const hhmm = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function useQrSvg(text: string, size = 220) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let alive = true;
    QRCode.toString(text, { type: "svg", margin: 1, width: size, color: { dark: "#0a0a0a", light: "#ffffff" } }).then((s) => alive && setSvg(s));
    return () => { alive = false; };
  }, [text, size]);
  return svg;
}

function download(name: string, href: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
}

// Cartaz para colar no ponto: QR grande, nome do ponto e o que a pessoa vai ver.
async function printPoster(c: QrCode) {
  const svg = await QRCode.toString(qrUrl(c), { type: "svg", margin: 1, width: 520 });
  const w = window.open("", "_blank", "width=720,height=960");
  if (!w) return;
  w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Cartaz · ${c.name}</title>
<style>@page{size:A5;margin:0}body{margin:0;font-family:Inter,system-ui,sans-serif;color:#0a0a0a}
.c{width:148mm;height:210mm;box-sizing:border-box;padding:14mm 12mm;display:flex;flex-direction:column;align-items:center;text-align:center;gap:6mm}
.t{background:#0e7aff;color:#fff;border-radius:6mm;padding:4mm 6mm;font-weight:700;font-size:20pt;line-height:1.15;width:100%;box-sizing:border-box}
.q svg{width:96mm;height:96mm}.n{font-size:18pt;font-weight:700}.l{font-size:11pt;color:#4d4d4d}.f{margin-top:auto;font-size:9pt;color:#808080}</style></head>
<body><div class="c"><div class="t">Aponte a câmera e veja os avisos deste ponto</div><div class="q">${svg}</div>
<div class="n">${c.name}</div><div class="l">Linhas ${c.lines.join(", ")} · ponto ${c.id}</div>
<div class="f">Urca · avisos aprovados pela Prefeitura do Rio · não precisa instalar nada</div></div>
<script>setTimeout(()=>print(),300)</script></body></html>`);
  w.document.close();
}

function Bars({ scans }: { scans: Scan[] }) {
  const today = new Date(new Date().toDateString()).getTime();
  const days = Array.from({ length: 7 }, (_, i) => {
    const start = today - (6 - i) * DAY;
    return { start, n: scans.filter((s) => { const t = new Date(s.at).getTime(); return t >= start && t < start + DAY; }).length };
  });
  const max = Math.max(1, ...days.map((d) => d.n));
  return (
    <div className="qr-bars" aria-label="Acessos nos últimos 7 dias">
      {days.map((d) => (
        <div key={d.start} title={`${new Date(d.start).toLocaleDateString("pt-BR")}: ${d.n} acessos`}>
          <span style={{ height: `${(d.n / max) * 100}%` }} className={d.n ? "" : "zero"} />
          <small>{new Date(d.start).toLocaleDateString("pt-BR", { weekday: "narrow" })}</small>
        </div>
      ))}
    </div>
  );
}

function QrMap({ codes, counts, selected, onSelect }: { codes: QrCode[]; counts: Map<string, number>; selected: string | null; onSelect: (code: string) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const markers = useRef<mapboxgl.Marker[]>([]);
  const theme = useTheme();
  useEffect(() => {
    if (!el.current || !token) return;
    mapboxgl.accessToken = token;
    const m = new mapboxgl.Map({ container: el.current, style: `mapbox://styles/mapbox/${theme === "dark" ? "dark" : "light"}-v11`, center: [-43.35, -22.9], zoom: 9.4, attributionControl: false });
    m.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "bottom-right");
    map.current = m;
    return () => { m.remove(); map.current = null; };
  }, [theme]);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    markers.current.forEach((k) => k.remove());
    markers.current = codes.map((c) => {
      const holder = document.createElement("div");
      const pin = document.createElement("button");
      const n = counts.get(c.code) ?? 0;
      pin.className = "qr-pin" + (c.active ? "" : " off") + (selected === c.code ? " on" : "");
      pin.title = `${c.name}: ${n} acessos`;
      pin.textContent = String(n);
      pin.onclick = () => onSelect(c.code);
      holder.appendChild(pin);
      return new mapboxgl.Marker({ element: holder }).setLngLat([c.lon, c.lat]).addTo(m);
    });
    if (codes.length) {
      const b = new mapboxgl.LngLatBounds();
      codes.forEach((c) => b.extend([c.lon, c.lat]));
      m.fitBounds(b, { padding: 50, maxZoom: 13, duration: 0 });
    }
  }, [codes, counts, selected, onSelect]);
  if (!token) return <div className="qr-map empty">Mapa indisponível: falta VITE_MAPBOX_TOKEN.</div>;
  return <div className="qr-map" ref={el} />;
}

function Detail({ c, scans }: { c: QrCode; scans: Scan[] }) {
  const url = qrUrl(c);
  const svg = useQrSvg(url, 200);
  const [copied, setCopied] = useState(false);
  const mine = scans.filter((s) => s.code === c.code);
  const last = mine.length ? mine[mine.length - 1].at : null;
  return (
    <div className="qr-detail">
      <div className="qr-detail-top">
        <div className="qr-img" dangerouslySetInnerHTML={{ __html: svg }} />
        <div className="qr-detail-info">
          <span className={"pill-s " + (c.active ? "green" : "amber")}><i />{c.active ? "Ativo" : "Pausado"}</span>
          <h2>{c.name}</h2>
          <p>Linhas {c.lines.join(", ")}</p>
          <p className="mono">{c.id} · código {c.code}</p>
          <div className="qr-stats">
            <div><b>{mine.length}</b><small>acessos</small></div>
            <div><b>{last ? hhmm(last) : "nenhum"}</b><small>último acesso</small></div>
          </div>
        </div>
      </div>
      <Bars scans={mine} />
      <div className="qr-actions">
        <button className="btn primary" onClick={() => printPoster(c)}><Icon name="doc" size={12} />Imprimir cartaz</button>
        <button className="btn" onClick={async () => download(`qr-${c.id}.png`, await QRCode.toDataURL(url, { width: 1024, margin: 2 }))}>Baixar PNG</button>
        <button className="btn" onClick={() => download(`qr-${c.id}.svg`, "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg))}>Baixar SVG</button>
        <button className="btn" onClick={() => { navigator.clipboard?.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }); }}>{copied ? "Copiado" : "Copiar link"}</button>
        <Link className="btn" to={`/ponto/${c.id}?qr=${c.code}`} target="_blank">Abrir como passageiro</Link>
      </div>
      <div className="qr-actions qr-actions-sec">
        <button className="btn" onClick={() => setActive(c.code, !c.active)}>{c.active ? "Pausar QR" : "Reativar QR"}</button>
        <button className="btn danger" onClick={() => removeCode(c.code)}>Excluir</button>
        <small>{c.active ? "Ao pausar, a página continua abrindo, mas o acesso deixa de ser contado." : "Pausado: a página abre, mas o acesso não é contado."}</small>
      </div>
    </div>
  );
}

function NewQr({ onClose, onCreated, taken }: { onClose: () => void; onCreated: (c: QrCode) => void; taken: Set<string> }) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return STOPS.filter((s) => !t || `${s.name} ${s.id} ${s.lines.join(" ")}`.toLowerCase().includes(t)).slice(0, 40);
  }, [q]);
  return (
    <div className="qr-modal" role="dialog" aria-modal="true" aria-label="Gerar QR code" onClick={onClose}>
      <div className="qr-modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="qr-modal-head"><h2>Gerar QR code</h2><button className="icon-btn" onClick={onClose} aria-label="Fechar">×</button></div>
        <label className="field" style={{ minWidth: 0 }}><Icon name="search" size={13} stroke={2.2} />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome do ponto, código ou linha" /></label>
        <small className="qr-modal-note">{STOPS.length} pontos das linhas monitoradas, do GTFS da SMTR.</small>
        <div className="qr-modal-list">
          {list.map((s) => (
            <button key={s.id} disabled={taken.has(s.id)} onClick={() => onCreated(createCode(s))}>
              <Icon name="pin" size={13} />
              <span><b>{s.name}</b><small>{s.id} · linhas {s.lines.join(", ")}</small></span>
              <em>{taken.has(s.id) ? "Já tem QR" : "Gerar"}</em>
            </button>
          ))}
          {!list.length ? <p className="empty">Nenhum ponto encontrado.</p> : null}
        </div>
      </div>
    </div>
  );
}

export function QrCodes() {
  const { codes, scans } = useQr();
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState("");
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    scans.forEach((s) => m.set(s.code, (m.get(s.code) ?? 0) + 1));
    return m;
  }, [scans]);
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return codes.filter((c) => !t || `${c.name} ${c.id} ${c.lines.join(" ")}`.toLowerCase().includes(t)).sort((a, b) => (counts.get(b.code) ?? 0) - (counts.get(a.code) ?? 0));
  }, [codes, counts, q]);
  const sel = codes.find((c) => c.code === selected) ?? rows[0] ?? null;
  const today = new Date(new Date().toDateString()).getTime();
  const todayCount = scans.filter((s) => new Date(s.at).getTime() >= today).length;
  const top = rows[0] && (counts.get(rows[0].code) ?? 0) > 0 ? rows[0] : null;
  const lastAt = (code: string) => { for (let i = scans.length - 1; i >= 0; i--) if (scans[i].code === code) return scans[i].at; return null; };
  return (
    <Shell title="QR Codes">
      <div className="page"><div className="col wide">
        <div className="qr-head">
          <div><h1 className="h1">QR Codes dos pontos</h1><p className="qr-sub">Cada QR abre a página do ponto com os avisos aprovados. Imprima o cartaz e cole no abrigo.</p></div>
          <button className="btn primary qr-new" onClick={() => setCreating(true)}><Icon name="plus" size={12} stroke={2.4} />Gerar QR code</button>
        </div>
        <div className="qr-kpis">
          <div><small>QR ativos</small><b>{codes.filter((c) => c.active).length}<span> de {codes.length}</span></b></div>
          <div><small>Acessos</small><b>{scans.length}</b></div>
          <div><small>Acessos hoje</small><b>{todayCount}</b></div>
          <div><small>Mais acessado</small><b className="txt">{top ? top.name : "sem acessos ainda"}</b></div>
        </div>
        {USING_MOCK ? <p className="qr-note"><Icon name="warn" size={12} />Modo demonstração: os acessos contam as aberturas feitas neste navegador. Com a API, contam todos os celulares.</p> : null}
        <div className="qr-grid">
          <div className="qr-left">
            <label className="field" style={{ minWidth: 0 }}><Icon name="search" size={13} stroke={2.2} /><span className="sr">Buscar</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar ponto, código ou linha" /></label>
            <div className="table-wrap"><table className="grid qr-table">
              <thead><tr><th>Ponto</th><th>Linhas</th><th>Acessos</th><th>Último</th><th>Situação</th></tr></thead>
              <tbody>
                {rows.map((c) => {
                  const last = lastAt(c.code);
                  return (
                    <tr key={c.code} className={sel?.code === c.code ? "on" : ""} onClick={() => setSelected(c.code)}>
                      <td><strong>{c.name}</strong><div className="mono qr-id">{c.id}</div></td>
                      <td>{c.lines.join(", ")}</td>
                      <td><strong>{counts.get(c.code) ?? 0}</strong></td>
                      <td style={{ color: "var(--muted)" }}>{last ? hhmm(last) : "nenhum"}</td>
                      <td><span className={"pill-s " + (c.active ? "green" : "amber")}><i />{c.active ? "Ativo" : "Pausado"}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
            {!rows.length ? <p className="empty">Nenhum QR code. Gere o primeiro.</p> : null}
            <QrMap codes={codes} counts={counts} selected={sel?.code ?? null} onSelect={setSelected} />
          </div>
          {sel ? <Detail c={sel} scans={scans} /> : null}
        </div>
      </div></div>
      {creating ? <NewQr taken={new Set(codes.map((c) => c.id))} onClose={() => setCreating(false)} onCreated={(c) => { setSelected(c.code); setCreating(false); }} /> : null}
    </Shell>
  );
}

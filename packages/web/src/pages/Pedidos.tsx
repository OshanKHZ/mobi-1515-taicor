import { useMemo } from "react";
import { Link } from "react-router-dom";
import { USING_MOCK } from "../api/client";
import { Icon } from "../components/Icon";
import { Shell } from "../components/Shell";
import { KIND_LABEL, marcarTratado, norm, usePedidos, type Kind, type Pedido } from "../pedidos";

// O que os passageiros perguntam e reportam nas páginas dos pontos.
const hhmm = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function group<T>(list: Pedido[], key: (p: Pedido) => string | null, make: (k: string, ps: Pedido[]) => T): T[] {
  const m = new Map<string, Pedido[]>();
  list.forEach((p) => { const k = key(p); if (k) m.set(k, [...(m.get(k) ?? []), p]); });
  return [...m.entries()].sort((a, b) => b[1].length - a[1].length).map(([k, ps]) => make(k, ps));
}

export function Pedidos() {
  const all = usePedidos();
  const destinos = useMemo(() => group(all.filter((p) => p.kind === "destino" && p.text), (p) => norm(p.text!), (_, ps) => ({
    nome: ps[ps.length - 1].text!, n: ps.length, atendido: ps.some((p) => p.served), pontos: [...new Set(ps.map((p) => p.stopName))],
  })), [all]);
  const naoPassou = useMemo(() => group(all.filter((p) => p.kind === "nao-passou"), (p) => `${p.line ?? "?"}|${p.stopId}`, (_, ps) => ({
    line: ps[0].line ?? "?", ponto: ps[0].stopName, stopId: ps[0].stopId, n: ps.length, ultimo: ps[ps.length - 1].at, abertos: ps.filter((p) => !p.tratado).length,
  })), [all]);
  const tipos = useMemo(() => (Object.keys(KIND_LABEL) as Kind[]).map((k) => ({ k, n: all.filter((p) => p.kind === k).length })), [all]);
  const max = Math.max(1, ...tipos.map((t) => t.n));
  const semLinha = destinos.filter((d) => !d.atendido);
  const recentes = [...all].reverse().slice(0, 12);
  return (
    <Shell title="Pedidos">
      <div className="page"><div className="col wide">
        <h1 className="h1">Pedidos dos passageiros</h1>
        <p className="qr-sub">O que as pessoas perguntam e reportam na página do ponto, aberta pelo QR code.</p>
        <div className="qr-kpis">
          <div><small>Pedidos</small><b>{all.length}</b></div>
          <div><small>Ônibus que não passaram</small><b>{all.filter((p) => p.kind === "nao-passou").length}</b></div>
          <div><small>Destino mais pedido</small><b className="txt">{destinos[0]?.nome ?? "nenhum ainda"}</b></div>
          <div><small>Destinos sem linha no ponto</small><b>{semLinha.length}</b></div>
        </div>
        {USING_MOCK ? <p className="qr-note"><Icon name="warn" size={12} />Modo demonstração: aparecem os pedidos feitos neste navegador. Com a API, chegam de todos os celulares.</p> : null}
        {!all.length ? (
          <div className="ped-vazio">
            <p>Nenhum pedido ainda.</p>
            <Link className="btn primary" to="/ponto/3053O00008C0" target="_blank">Abrir a página do ponto Malafaia</Link>
          </div>
        ) : (
          <div className="ped-grid">
            <section className="ped-card">
              <h2>Ônibus que não passaram</h2>
              {naoPassou.length ? (
                <div className="table-wrap"><table className="grid"><thead><tr><th>Linha</th><th>Ponto</th><th>Reportes</th><th>Último</th><th><span className="sr">Ações</span></th></tr></thead>
                  <tbody>{naoPassou.map((r) => <tr key={r.line + r.stopId}><td><strong>{r.line}</strong></td><td>{r.ponto}</td><td><strong>{r.n}</strong></td><td style={{ color: "var(--muted)" }}>{hhmm(r.ultimo)}</td>
                    <td><span className="ped-acoes">
                      <Link className="btn" to={`/ponto/${r.stopId}`} target="_blank">Abrir ponto</Link>
                      <Link className="btn" to="/casos">Casos da {r.line}</Link>
                      {r.abertos ? <button className="btn" onClick={() => marcarTratado(r.line, r.stopId)}>Marcar como tratado</button> : <span className="pill-s green"><i />Tratado</span>}
                    </span></td></tr>)}</tbody></table></div>
              ) : <p className="empty">Nenhum reporte.</p>}
            </section>
            <section className="ped-card">
              <h2>Destinos mais pedidos</h2>
              {destinos.length ? (
                <div className="table-wrap"><table className="grid"><thead><tr><th>Destino</th><th>Pedidos</th><th>Linha no ponto</th><th>De onde</th></tr></thead>
                  <tbody>{destinos.slice(0, 10).map((d) => <tr key={d.nome}><td><strong>{d.nome}</strong></td><td><strong>{d.n}</strong></td>
                    <td><span className={"pill-s " + (d.atendido ? "green" : "amber")}><i />{d.atendido ? "Tem" : "Não tem"}</span></td>
                    <td style={{ color: "var(--muted)" }}>{d.pontos.join(", ")}</td></tr>)}</tbody></table></div>
              ) : <p className="empty">Nenhum destino pedido.</p>}
            </section>
            <section className="ped-card">
              <h2>Perguntas por tipo</h2>
              <div className="ped-barras">
                {tipos.map((t) => <div key={t.k}><span>{KIND_LABEL[t.k]}</span><i><b style={{ width: `${(t.n / max) * 100}%` }} /></i><strong>{t.n}</strong></div>)}
              </div>
            </section>
            <section className="ped-card">
              <h2>Últimos pedidos</h2>
              <ul className="ped-feed">
                {recentes.map((p, i) => <li key={i}><span className="ped-tipo">{KIND_LABEL[p.kind]}</span><span>{p.text ?? (p.line ? `Linha ${p.line}` : "")}<small>{p.stopName} · {hhmm(p.at)}</small></span></li>)}
              </ul>
            </section>
          </div>
        )}
      </div></div>
    </Shell>
  );
}

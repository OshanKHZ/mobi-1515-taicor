import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getOccurrence, investigate, listAlerts, reviewAlert, USING_MOCK } from "../api/client";
import type { AgentName, Alert, Draft, InvestigationEvent, Occurrence } from "../api/types";
import { Composer, type Anexo } from "../components/Composer";
import { useSessao } from "../conta";
import { Icon } from "../components/Icon";
import { Connection, Signal } from "../components/Occurrence";
import { Shell } from "../components/Shell";
import { markInvestigated } from "../state";

type Tool = { id: string; source: string; tool: string; label: string; done: boolean };
type Item =
  | { kind: "text"; agent: AgentName; text: string }
  | { kind: "group"; id: string; agent: AgentName; title: string; tools: Tool[] }
  | { kind: "draft"; draft: Draft };

const REASONS = ["É falso alarme", "Não muda a espera de ninguém", "Outro motivo"];

export function Case() {
  const { id = "" } = useParams();
  const [alert, setAlert] = useState<Alert | null>(null);
  const [occ, setOcc] = useState<Occurrence | null>(null);
  const [pending, setPending] = useState(0);
  const [items, setItems] = useState<Item[]>([]);
  const [notas, setNotas] = useState<{ text: string; files: Anexo[]; autor: string; at: string }[]>([]);
  const eu = useSessao();
  const [thinking, setThinking] = useState<{ seconds: number; tokens: number } | null>(null);
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState<AgentName | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(true);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);

  const apply = (e: InvestigationEvent) => {
    if (e.type === "thinking") return setThinking({ seconds: e.seconds, tokens: e.tokens });
    if (e.type === "done") { setThinking(null); setBusy(null); markInvestigated(id); return; }
    setThinking(null);
    if (e.type === "text") { setBusy(e.agent); setItems((x) => [...x, { kind: "text", agent: e.agent, text: e.text }]); }
    if (e.type === "group") { setBusy(e.agent); setItems((x) => [...x, { kind: "group", id: e.id, agent: e.agent, title: e.title, tools: [] }]); }
    if (e.type === "tool_start") setItems((x) => x.map((i) => (i.kind === "group" && i.id === e.group ? { ...i, tools: [...i.tools, { id: e.id, source: e.source, tool: e.tool, label: e.label, done: false }] } : i)));
    if (e.type === "tool_end") setItems((x) => x.map((i) => (i.kind === "group" ? { ...i, tools: i.tools.map((t) => (t.id === e.id ? { ...t, done: true } : t)) } : i)));
    if (e.type === "draft") { setMessage(e.draft.message); setItems((x) => [...x, { kind: "draft", draft: e.draft }]); }
    if (e.type === "question") setItems((x) => [...x, { kind: "text", agent: e.agent, text: e.text }]);
  };

  useEffect(() => {
    let alive = true;
    setItems([]); setError(""); setAlert(null); setOcc(null);
    // O caso do engine é complemento: sem ele, a Central segue só com o alerta.
    Promise.all([listAlerts(), getOccurrence(id).catch(() => null)])
      .then(([all, c]) => {
        if (!alive) return;
        setPending(all.filter((a) => a.status === "pending").length);
        const a = all.find((x) => x.id === id) ?? null;
        setAlert(a);
        if (!a) return setError("Caso não encontrado.");
        setOcc(c);
        // Conexão: a evidência já está no caso; o aviso é a proposta da seed.
        if (c?.kind === "connection_at_risk") return setMessage(a.proposal);
        if (a.status !== "pending") return;
        const ctl = new AbortController();
        abort.current = ctl;
        setRunning(true);
        investigate(id, (e) => alive && apply(e), ctl.signal)
          .then((version) => {
            if (alive && typeof version === "number") setAlert((current) => current && ({ ...current, proposal_version: version }));
          })
          .catch((e) => alive && !ctl.signal.aborted && setError(String(e.message ?? e)))
          .finally(() => alive && setRunning(false));
      })
      .catch((e) => alive && setError(String(e.message ?? e)));
    return () => { alive = false; abort.current?.abort(); };
  }, [id]);

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [items, thinking, asking, alert?.status]);

  const stop = () => { abort.current?.abort(); setRunning(false); setThinking(null); setBusy(null); };

  const decide = async (decision: "approved" | "rejected") => {
    if (!alert) return;
    setSaving(true); setError("");
    try {
      const updated = await reviewAlert(alert.id, decision, message.trim() || undefined, alert.proposal_version);
      setAlert(updated); setOpen(false); setEditing(false); setAsking(false);
      setPending((n) => Math.max(0, n - 1));
    } catch (e) {
      setError(String((e as Error).message ?? e));
    } finally { setSaving(false); }
  };

  const kb = (n: number) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1).replace(".", ",")} MB`);
  const reviewed = alert && alert.status !== "pending";
  return (
    <Shell title="Central" pending={pending} busy={running ? busy : null}>
      <div className="page"><div className="col thread">
        {alert && occ?.kind === "connection_at_risk" ? (
          <Connection occ={occ} alert={alert} saving={saving} onApprove={() => decide("approved")} />
        ) : alert && alert.gap_seconds != null ? (
          <div className="opener">
            <span><small>Vigia · {alert.replay_time.slice(0, 5)}</small>Linha {alert.line} está há {Math.round(alert.gap_seconds / 60)} min sem passar no {alert.stop_name}, sentido {alert.direction}</span>
            {running ? <button className="stop" onClick={stop} aria-label="Parar a investigação"><i /></button> : null}
          </div>
        ) : null}

        <div className="body">
          {occ?.kind === "headway_gap" ? <Signal occ={occ} /> : null}
          {items.map((it, n) =>
            it.kind === "text" ? (
              <p key={n} className="fade">{it.text}</p>
            ) : it.kind === "group" ? (
              <div key={n} className="tree fade">
                <div className="tree-head"><Icon name="book" size={12} />{it.title}</div>
                {it.tools.map((t) => (
                  <div key={t.id}>
                    <div className="tree-bar" />
                    <div className="tree-row">
                      {t.done ? <span className="check"><Icon name="check" size={12} stroke={2.4} /></span> : <span className="spin" role="status" aria-label="Consultando" />}
                      {t.source ? <span className="kbd">{t.source}</span> : null}
                      <span>{t.tool ? <span className="mono">{t.tool}</span> : null} {t.label}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div key={n} className="card fade">
                <button className="card-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
                  <Icon name={open ? "down" : "right"} size={10} stroke={2.6} />
                  <span className="kbd">{alert?.line}</span>
                  <strong>{it.draft.title}</strong>
                  <span className={"tag" + (alert?.status === "approved" ? " blue" : alert?.status === "rejected" ? " red" : "")}>
                    {alert?.status === "approved" ? "Publicado" : alert?.status === "rejected" ? "Rejeitado" : "Rascunho"}
                  </span>
                </button>
                {open ? (
                  <>
                    <dl className="card-sec kv">
                      {it.draft.rows.map((r) => (<div key={r.label} style={{ display: "contents" }}><dt>{r.label}</dt><dd>{r.value}</dd></div>))}
                      <dt>Texto</dt>
                      <dd>
                        {editing ? (
                          <><label className="sr" htmlFor="edit-msg">Texto do aviso</label><textarea id="edit-msg" className="edit" value={message} maxLength={500} onChange={(e) => setMessage(e.target.value)} /></>
                        ) : (alert?.message ?? message)}
                      </dd>
                    </dl>
                    <div className="card-sec"><ol className="steps">{it.draft.steps.map((s) => <li key={s}>{s}</li>)}</ol></div>
                    {!reviewed ? (
                      <div className="card-actions">
                        <button className="btn primary" disabled={saving || !message.trim()} onClick={() => decide("approved")}>Aprovar e publicar</button>
                        <button className="btn" onClick={() => setEditing((e) => !e)}>{editing ? "Concluir edição" : "Editar"}</button>
                        <button className="btn" onClick={() => setAsking(true)}>Agora não</button>
                      </div>
                    ) : null}
                  </>
                ) : null}
              </div>
            ),
          )}

          {thinking ? (
            <div className="thinking" role="status">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="6" cy="6" r="1.6" /><circle cx="12" cy="6" r="1.6" /><circle cx="18" cy="6" r="1.6" /><circle cx="6" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="6" cy="18" r="1.6" /></svg>
              <b>Pensando</b><span>0m {thinking.seconds}s · {thinking.tokens} tokens</span>
            </div>
          ) : null}

          {asking && !reviewed ? (
            <div className="ask fade">
              <div className="ask-head"><span className="q">?</span>Por que não publicar?</div>
              {REASONS.map((r, i) => (
                <button key={r} className={"opt" + (reason === i ? " on" : "")} onClick={() => setReason(i)} aria-pressed={reason === i}>
                  <span className={"key" + (reason === i ? " on" : "")}>{reason === i ? <Icon name="check" size={11} stroke={3.2} /> : "ABC"[i]}</span>{r}
                </button>
              ))}
              <div style={{ display: "flex", gap: 6, paddingTop: 2 }}>
                <button className="btn primary" disabled={saving || reason === null} onClick={() => decide("rejected")}>Continuar</button>
                <button className="btn" onClick={() => { setAsking(false); setReason(null); }}>Voltar</button>
              </div>
            </div>
          ) : null}

          {alert?.status === "approved" ? (
            <p className="fade">Publicado. O aviso já aparece na <Link to={`/ponto/${alert.stop_id}`} style={{ textDecoration: "underline" }}>consulta do ponto {alert.stop_name}</Link>.</p>
          ) : null}
          {alert?.status === "rejected" ? (
            <div className="answered fade"><span className="q">?</span>Por que não publicar?{reason !== null ? <span className="pill"><Icon name="check" size={11} stroke={3} />{REASONS[reason]}</span> : null}<span style={{ color: "var(--muted)" }}>Decisão registrada, nenhum aviso foi publicado.</span></div>
          ) : null}
          {notas.map((nt, k) => (
            <div key={k} className="nota-caso fade">
              <small>{nt.autor} · {new Date(nt.at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</small>
              {nt.text ? <p>{nt.text}</p> : null}
              {nt.files.map((f) => (
                <div key={f.url} className="nota-anexo">
                  {f.type.startsWith("image/") ? <a href={f.url} target="_blank" rel="noreferrer"><img src={f.url} alt={f.name} /></a> : <span className="nota-doc"><Icon name="doc" size={14} /></span>}
                  <span><b>{f.name}</b><small>{kb(f.size)}</small>
                    <em>{f.resumo ? `Análise: ${f.resumo}` : f.type.startsWith("image/") ? (USING_MOCK ? "Imagem anexada ao caso. A leitura da imagem pelo Investigador acontece com a API ligada." : "Imagem enviada ao Investigador.") : "Arquivo anexado ao caso."}</em></span>
                </div>
              ))}
            </div>
          ))}
          {error ? <p role="alert" style={{ color: "#b42318" }}>{error}</p> : null}
          <div ref={end} />
        </div>
      </div></div>
      <div className="dock"><div className="col"><Composer attach placeholder="Adicione uma orientação ou anexe uma imagem, CSV ou PDF" onSend={(text, files) => setNotas((x) => [...x, { text, files, autor: eu?.nome ?? "Você", at: new Date().toISOString() }])} /></div></div>
    </Shell>
  );
}

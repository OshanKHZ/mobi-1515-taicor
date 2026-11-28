import { useEffect, useRef, useState } from "react";
import { alertGeo, listAlerts } from "../api/client";
import type { Notice } from "../api/types";
import type { Approaching } from "../eta";
import { norm, registrar, type Kind } from "../pedidos";
import { eta } from "./BusQueue";
import { Icon } from "./Icon";
import symbol from "../assets/urca-symbol-azul.svg";

// Assistente da página do ponto. Responde com os dados do próprio ponto
// (fila de chegada, linhas e pontos do trajeto, avisos aprovados) e registra
// cada pedido para a Central ver o que os passageiros mais pedem.

interface LineInfo { line: string; direction: string; after: string[]; before: string[] } // pontos depois e antes deste, na ordem
interface Msg { from: "eu" | "urca"; text: string; chips?: { label: string; act: () => void }[] }

const km = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`);

export function StopChat({ stopId, stopName, queue, notices }: { stopId: string; stopName: string; queue: Approaching[]; notices: Notice[] }) {
  const [lines, setLines] = useState<LineInfo[]>([]);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [mode, setMode] = useState<"livre" | "destino">("livre");
  const box = useRef<HTMLDivElement>(null);
  const q = useRef(queue);
  q.current = queue;

  useEffect(() => {
    let alive = true;
    (async () => {
      const out: LineInfo[] = [];
      for (const a of await listAlerts()) {
        if (out.some((l) => l.line === a.line)) continue;
        const g = await alertGeo(a.id);
        const stops = g?.stops ?? [];
        const i = a.stop_id === stopId ? stops.findIndex((s) => norm(s.name) === norm(a.stop_name)) : stops.findIndex((s) => s.id === stopId);
        if (a.stop_id !== stopId && i < 0) continue;
        out.push({ line: a.line, direction: a.direction, after: stops.slice(Math.max(0, i + 1)).map((s) => s.name), before: stops.slice(0, Math.max(0, i)).map((s) => s.name) });
      }
      if (alive) setLines(out);
    })().catch(() => {});
    return () => { alive = false; };
  }, [stopId]);

  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight, behavior: "smooth" }); }, [msgs]);

  const log = (kind: Kind, extra: { text?: string; line?: string; served?: boolean } = {}) => registrar({ stopId, stopName, kind, ...extra });
  const say = (eu: string | null, urca: Msg) => setMsgs((m) => [...m, ...(eu ? [{ from: "eu" as const, text: eu }] : []), urca]);

  function proximo(eu = "Quando chega o próximo ônibus?", line?: string) {
    const list = q.current.filter((b) => !line || b.line === line);
    log("proximo", { line, text: eu });
    if (!list.length) return say(eu, { from: "urca", text: line ? `Nenhum ${line} a caminho agora. Se você está esperando há muito tempo, me avise que o ônibus não passou.` : "Nenhum ônibus das linhas deste ponto está a caminho agora.", chips: [{ label: "O ônibus não passou", act: () => naoPassou() }] });
    const [a, b] = list;
    say(eu, { from: "urca", text: `O próximo é o ${a.line} sentido ${a.direction}, chega em ${eta(a.seconds)} (está a ${km(a.meters)}).` + (b ? ` Depois vem o ${b.line} em ${eta(b.seconds)}.` : "") });
  }

  function destinoPergunta() {
    setMode("destino");
    say("Quero ir para outro lugar", { from: "urca", text: "Para onde você quer ir? Digite o bairro, a rua ou o nome do ponto." });
  }

  function destino(dest: string) {
    setMode("livre");
    const d = norm(dest);
    const hits = lines
      .map((l) => ({ l, k: l.after.findIndex((s) => norm(s).includes(d)) }))
      .filter((h) => h.k >= 0)
      .sort((x, y) => x.k - y.k);
    const back = lines.find((l) => l.before.some((s) => norm(s).includes(d)));
    log("destino", { text: dest, served: hits.length > 0 || !!back, line: hits[0]?.l.line ?? back?.line });
    if (!hits.length && back) return say(dest, { from: "urca", text: `${back.before.find((s) => norm(s).includes(d))} fica no sentido contrário. Pegue o ${back.line} no ponto do outro lado da rua.` });
    if (!hits.length) return say(dest, { from: "urca", text: `Nenhuma linha deste ponto passa por "${dest}". Registrei seu pedido para a equipe da Prefeitura, que usa esses pedidos para planejar as linhas.` });
    const h = hits[0];
    const next = q.current.find((b) => b.line === h.l.line);
    say(dest, { from: "urca", text: `Pegue o ${h.l.line} sentido ${h.l.direction} e desça em ${h.l.after[h.k]}, ${h.k + 1} ${h.k ? "pontos" : "ponto"} depois daqui.` + (next ? ` O próximo ${h.l.line} chega em ${eta(next.seconds)}.` : ` Agora não há ${h.l.line} a caminho.`) });
  }

  // Antes de registrar um reporte, confirma a linha com o passageiro.
  function confirmar(line: string | undefined, eu: string) {
    if (!line) return naoPassou(undefined, eu);
    say(eu, { from: "urca", text: `Você quer avisar a Central que o ${line} não passou no ponto ${stopName}?`, chips: [
      { label: `Sim, o ${line} não passou`, act: () => naoPassou(line) },
      { label: "Não, só quero saber quando chega", act: () => proximo("Quando chega?", line) },
    ] });
  }

  function naoPassou(line?: string, eu?: string) {
    if (!line && lines.length > 1) return say(eu ?? "O ônibus não passou", { from: "urca", text: "Qual linha você está esperando?", chips: lines.map((l) => ({ label: l.line, act: () => naoPassou(l.line) })) });
    const ln = line ?? lines[0]?.line;
    if (!ln) return say(eu ?? "O ônibus não passou", { from: "urca", text: "Qual linha você está esperando? Escreva o número, por exemplo: o 371 não passou." });
    log("nao-passou", { line: ln });
    say(eu ?? (line ? `Linha ${line}` : "O ônibus não passou"), { from: "urca", text: `Obrigado. Registrei que o ${ln} não passou no ponto ${stopName}. A equipe da Central recebe esse aviso junto com o GPS da linha.` });
  }

  function avisos() {
    log("aviso");
    say("Tem algum aviso para este ponto?", { from: "urca", text: notices.length ? notices.map((n) => `Linha ${n.line}: ${n.message}`).join(" ") : "Nenhum aviso da Prefeitura para este ponto agora." });
  }

  function enviar() {
    const t = text.trim();
    if (!t) return;
    setText("");
    if (mode === "destino") return destino(t);
    const n = norm(t);
    const line = lines.find((l) => n.includes(l.line))?.line ?? n.match(/\b(\d{2,4}[a-z]?)\b/)?.[1]?.toUpperCase();
    if (/(nao|n) (passou|chegou|veio|apareceu)|atrasad|furou/.test(n)) return confirmar(line ?? (lines.length === 1 ? lines[0].line : undefined), t);
    if (/(ir|chegar|vou|levar) (para|pra|ate|no|na)\s+(.+)/.test(n)) return destino(t.replace(/^.*?\b(para|pra|até|ate|no|na)\b\s+/i, ""));
    if (line || /chega|proxim|quando|demora|quanto tempo/.test(n)) return proximo(t, line);
    if (/aviso|problema|desvio/.test(n)) return avisos();
    log("outro", { text: t });
    say(t, { from: "urca", text: "Ainda não sei responder isso. Posso dizer quando chega o próximo ônibus, qual linha pegar para um destino ou registrar que o ônibus não passou." });
  }

  return (
    <section className="chat" aria-label="Pergunte à Urca">
      <div className="chat-head"><img src={symbol} alt="" /><b>Pergunte à Urca</b></div>
      <div className="chat-msgs" ref={box} aria-live="polite">
        {!msgs.length ? <p className="chat-vazio">Escolha uma pergunta ou escreva a sua.</p> : null}
        {msgs.map((m, i) => (
          <div key={i} className={"chat-msg " + m.from}>
            <p>{m.text}</p>
            {m.chips ? <div className="chat-chips">{m.chips.map((c) => <button key={c.label} onClick={c.act}>{c.label}</button>)}</div> : null}
          </div>
        ))}
      </div>
      <div className="chat-chips prontas">
        <button onClick={() => proximo()}>Quando chega o próximo?</button>
        <button onClick={destinoPergunta}>Quero ir para…</button>
        <button onClick={() => naoPassou()}>O ônibus não passou</button>
        <button onClick={avisos}>Tem algum aviso?</button>
      </div>
      <form className="chat-form" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={mode === "destino" ? "Ex.: Cezanne, Méier, Norte Shopping" : "Escreva sua pergunta"} aria-label="Sua pergunta" />
        <button type="submit" aria-label="Enviar" disabled={!text.trim()}><Icon name="up" size={14} stroke={2.4} /></button>
      </form>
    </section>
  );
}

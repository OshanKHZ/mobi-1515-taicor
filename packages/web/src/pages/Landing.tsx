import { useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "../components/Icon";

// Página de apresentação do produto. Estrutura inspirada em landings de SaaS
// (hero de tela cheia, faixa de módulos, seções alternadas), com conteúdo,
// marca e imagens próprios. O logo é um espaço reservado até termos o oficial.

const token = import.meta.env.VITE_MAPBOX_TOKEN as string | undefined;
const heroMap = token
  ? `https://api.mapbox.com/styles/v1/mapbox/dark-v11/static/-43.30,-22.90,11.3,0/1280x800@2x?access_token=${token}`
  : "";

const MODULES: [string, string][] = [
  ["pulse", "Vigia 24 horas"], ["warn", "Buraco de intervalo"], ["swap", "Conexão em risco"], ["bus", "Previsão de chegada"],
  ["search", "Investigação por IA"], ["check", "Aprovação humana"], ["pin", "Aviso no ponto"], ["doc", "Trilha de evidências"],
  ["route", "Feed GTFS-Realtime"], ["play", "Replay da operação"],
];

const FEATURES = [
  { icon: "pulse", title: "Vigia 24 horas", text: "Confere as linhas a cada ciclo e abre um caso só quando algo foge do normal." },
  { icon: "search", title: "Investigação por IA", text: "Separa ônibus que faltou de GPS que falhou, consultando os dados com ferramentas." },
  { icon: "pin", title: "Aviso no ponto", text: "O aviso aprovado aparece na página de cada ponto afetado, aberta pelo QR code." },
  { icon: "doc", title: "Tudo auditável", text: "Cada consulta, veredito e decisão fica registrado, com quem decidiu e quando." },
];

const TABS = [
  { id: "op", label: "Operação", text: "Do alerta à decisão sem trocar de tela: fila priorizada, mapa da linha, investigação dos agentes e aprovação do aviso." },
  { id: "pass", label: "Passageiro", text: "A página do ponto mostra os avisos aprovados e se atualiza sozinha. Sem instalar app, aberta pelo QR code." },
  { id: "dados", label: "Dados", text: "GPS e trajetos da SMTR cruzados em tempo real, com a regra de usar só o que já tinha chegado em cada instante." },
  { id: "aud", label: "Auditoria", text: "Concordância entre IA e operador, histórico de decisões e casos arquivados que podem ser reabertos." },
];

const NUMBERS = [
  { n: "3 mi", l: "passageiros por dia no transporte municipal" },
  { n: "494", l: "linhas planejadas no GTFS da SMTR" },
  { n: "7.490", l: "pontos de ônibus na cidade" },
  { n: "~1/min", l: "caso novo de intervalo anormal num sábado de manhã" },
];

const STEPS = [
  { t: "Replay", s: "Hoje" },
  { t: "Piloto com a SMTR", s: "Próximo passo" },
  { t: "Feed público", s: "Google Maps e Moovit" },
  { t: "Rede inteira", s: "Ônibus, BRT e VLT" },
];

const TRUST = [
  { icon: "pulse", title: "Regra causal do GPS", text: "Nenhuma previsão usa um registro que ainda não tinha chegado no instante simulado." },
  { icon: "check", title: "Humano aprova", text: "Aviso público nunca sai sem a decisão de uma pessoa." },
  { icon: "search", title: "Segundo modelo revisa", text: "Quem avalia o alerta não é o mesmo modelo que o encontrou." },
  { icon: "doc", title: "Trilha de evidências", text: "Cada passo da investigação fica guardado e pode ser conferido." },
];

const FAQ = [
  { q: "De onde vêm os dados?", a: "Do GPS dos ônibus e do GTFS planejado, ambos publicados pela SMTR, da Prefeitura do Rio." },
  { q: "A IA publica avisos sozinha?", a: "Não. Ela investiga e sugere. Só arquiva sozinha falsos alarmes com certeza alta, e qualquer aviso público passa pela aprovação de uma pessoa." },
  { q: "Isso aparece no Google Maps?", a: "O aviso é gerado no formato GTFS-Realtime, que esses apps leem. A publicação depende da conta da SMTR." },
  { q: "Funciona com dado ao vivo?", a: "A demonstração roda em replay de dados reais. O mesmo motor lê o feed em tempo real da SMTR." },
  { q: "Sabe quantas pessoas estão esperando?", a: "Não. Os dados registram passagens de ônibus, não passageiros. Por isso falamos em pontos afetados." },
];

export function Landing() {
  const [tab, setTab] = useState("op");
  const [open, setOpen] = useState<number | null>(0);
  const cur = TABS.find((t) => t.id === tab)!;
  return (
    <div className="lp">
      <section className="lp-hero" style={heroMap ? { backgroundImage: `linear-gradient(180deg, rgba(5,10,20,.55) 0%, rgba(5,10,20,.25) 45%, rgba(5,10,20,.8) 100%), url(${heroMap})` } : undefined}>
        <header className="lp-nav">
          <a href="#topo" className="lp-logo" aria-label="Página inicial"><span className="lp-logo-mark"><Icon name="pulse" size={14} stroke={3} /></span>Central de Mobilidade</a>
          <nav className="lp-links" aria-label="Seções">
            <a href="#agentes">Produto</a><a href="#plataforma">Plataforma</a><a href="#perguntas">Perguntas</a>
          </nav>
          <div className="lp-actions">
            <Link to="/ponto/3053O00008C0" className="lp-ghost">Sou passageiro</Link>
            <Link to="/central" className="lp-btn light">Abrir a Central</Link>
          </div>
        </header>
        <div className="lp-hero-body" id="topo">
          <h1>
            Cada ônibus <span className="pill bus"><Icon name="bus" size={22} /> 371</span> que falta,
            <br />visto <span className="pill map"><Icon name="pin" size={22} /></span> e avisado
            <br /><span className="pill toggle"><i /></span> na hora.
          </h1>
          <p>Agentes de IA vigiam as linhas do Rio, investigam cada falha e entregam o aviso pronto para a equipe aprovar.</p>
          <Link to="/central" className="lp-btn light big">Ver a demonstração</Link>
        </div>
        <div className="lp-marquee" aria-label="Módulos">
          <div className="lp-track">
            {[...MODULES, ...MODULES].map(([i, t], k) => (
              <span key={k} aria-hidden={k >= MODULES.length}><b><Icon name={i} size={13} /></b>{t}</span>
            ))}
          </div>
        </div>
      </section>

      <main className="lp-main">
        <section className="lp-sec gray" id="agentes">
          <div className="lp-wrap">
            <div className="lp-split">
              <h2>Agentes trabalhando em toda a operação</h2>
              <p>Vigiam, investigam, revisam e avisam. Com a autonomia que a Prefeitura definir e a equipe supervisionando.</p>
            </div>
            <div className="lp-cards">
              <div className="lp-card blue">
                <div className="mock">
                  <div className="mock-head"><span className="badge-s">371</span>Malafaia · 12 min sem passar</div>
                  <div className="mock-row"><Icon name="check" size={12} stroke={2.6} /><code>onibus_da_linha</code> 28 com sinal</div>
                  <div className="mock-row"><Icon name="check" size={12} stroke={2.6} /><code>onibus_sem_tracado</code> nenhum perto</div>
                  <div className="mock-row"><span className="mini-spin" /><code>idade_do_sinal</code> consultando…</div>
                </div>
                <div className="lp-card-foot"><h3>Investigação por IA</h3><p>Confere se faltou ônibus ou se foi falha de GPS antes de sugerir qualquer aviso.</p></div>
              </div>
              <div className="lp-card soft">
                <div className="stack">
                  <div className="stack-item dim"><span className="tick">Aprovado</span>Aviso no ponto Etelvina<small>linha 918</small></div>
                  <div className="stack-item"><span className="tick blue">Aprovar</span>Aviso no ponto Malafaia<small>linha 371 · 6 pontos</small></div>
                  <div className="stack-item dim">Conexão 898 → 809<small>Estação Santa Cruz</small></div>
                </div>
                <div className="lp-card-foot"><h3>A equipe no controle</h3><p>Nada é publicado sem uma pessoa aprovar.</p></div>
              </div>
            </div>
            <div className="lp-feats">
              {FEATURES.map((f) => (
                <div key={f.title}><b className="ic"><Icon name={f.icon} size={14} /></b><h3>{f.title}</h3><p>{f.text}</p></div>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-sec white">
          <div className="lp-wrap narrow">
            <p className="lp-statement">
              A IA investiga, <span className="pill sm bus"><Icon name="search" size={16} /></span> a equipe <span className="pill sm map"><Icon name="check" size={16} /></span> decide, <span className="pill sm toggle"><i /></span> sempre.
            </p>
          </div>
        </section>

        <section className="lp-blue" id="plataforma">
          <div className="lp-wrap lp-blue-grid">
            <div>
              <h2>Uma central para detectar, investigar e avisar</h2>
              <div className="lp-tabs" role="tablist">
                {TABS.map((t) => (
                  <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>{t.label}</button>
                ))}
              </div>
              <p className="lp-tab-text">{cur.text}</p>
              <Link to="/central" className="lp-btn light">Abrir a Central</Link>
            </div>
            <div className="lp-shot" aria-hidden="true">
              <div className="shot-side"><i /><i className="on" /><i /><i /></div>
              <div className="shot-main">
                <div className="shot-top">Central · Vigiando 300 linhas</div>
                <div className="shot-grid">
                  <div className="shot-kpi"><small>Casos abertos</small><b>6</b></div>
                  <div className="shot-kpi"><small>Pontos esperando</small><b>6</b></div>
                  <div className="shot-list">
                    {["371 · Malafaia", "918 · Etelvina", "863 · Lagoa Santa", "624 · Silverio"].map((r, i) => <div key={r}><span className={i === 0 ? "dot on" : "dot"} />{r}</div>)}
                  </div>
                  <div className="shot-map"><svg viewBox="0 0 200 110" aria-hidden="true"><path d="M8 80 C50 70 70 40 110 46 C140 50 160 30 192 22" fill="none" stroke="#9db8ee" strokeWidth="5" strokeLinecap="round" /><path d="M60 58 C80 48 95 44 110 46" fill="none" stroke="#e8672c" strokeWidth="5" strokeDasharray="2 6" strokeLinecap="round" /><circle cx="110" cy="46" r="6" fill="#e8672c" stroke="#fff" strokeWidth="2" /><rect x="50" y="56" width="12" height="12" rx="3" fill="#1d4ed8" stroke="#fff" strokeWidth="2" /></svg></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-sec white tight">
          <div className="lp-wrap">
            <h2 className="center">O Rio em números</h2>
            <div className="lp-nums">{NUMBERS.map((x) => <div key={x.l}><b>{x.n}</b><span>{x.l}</span></div>)}</div>
            <p className="lp-note">Passageiros: Desafio Rio 2025 (SMTR). Linhas e pontos: GTFS da SMTR. Casos por minuto: medido nos sábados de 07, 14 e 21/11/2026, das 10h às 11h30.</p>
          </div>
        </section>

        <section className="lp-sec white">
          <div className="lp-wrap center-col">
            <h2 className="center">Do replay à rede inteira</h2>
            <p className="lp-sub">O mesmo motor que roda a demonstração lê o feed em tempo real da SMTR.</p>
            <div className="lp-steps">
              {STEPS.map((s, i) => <div key={s.t} className={i === 0 ? "on" : ""}><i /><b>{s.t}</b><span>{s.s}</span></div>)}
            </div>
          </div>
        </section>

        <section className="lp-sec gray">
          <div className="lp-wrap">
            <div className="lp-split"><h2>Confiança em cada decisão</h2><p>Feito para um órgão público: auditável, revisado por pessoas e honesto sobre o que os dados não mostram.</p></div>
            <div className="lp-feats">{TRUST.map((f) => <div key={f.title}><b className="ic"><Icon name={f.icon} size={14} /></b><h3>{f.title}</h3><p>{f.text}</p></div>)}</div>
          </div>
        </section>

        <section className="lp-sec white lp-cta">
          <div className="lp-wrap center-col">
            <h2 className="center">Você cuida da cidade.<br />A Central cuida da operação.</h2>
            <p className="lp-sub">Com a autonomia que você definir e a equipe supervisionando.</p>
            <Link to="/central" className="lp-btn blue big">Ver a demonstração</Link>
          </div>
        </section>

        <section className="lp-sec white" id="perguntas">
          <div className="lp-wrap lp-faq">
            <h2>Perguntas frequentes</h2>
            <div>
              {FAQ.map((f, i) => (
                <div key={f.q} className="lp-q">
                  <button onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>{f.q}<Icon name={open === i ? "down" : "plus"} size={14} /></button>
                  {open === i ? <p>{f.a}</p> : null}
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-foot">
        <div className="lp-wrap lp-foot-row">
          <span className="lp-logo dark"><span className="lp-logo-mark"><Icon name="pulse" size={12} stroke={3} /></span>Central de Mobilidade</span>
          <span>Builders Day 1565 × Taicor · Dados: SMTR, Prefeitura do Rio de Janeiro</span>
        </div>
      </footer>
    </div>
  );
}

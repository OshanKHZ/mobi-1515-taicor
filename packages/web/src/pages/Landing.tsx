import { useState } from "react";
import { Link } from "react-router-dom";
import shot from "../assets/central-mapa.jpg";
import logo from "../assets/urca-logo.svg";
import symbol from "../assets/urca-symbol.svg";
import logoAzul from "../assets/urca-logo-azul.svg";
import { Icon } from "../components/Icon";
import { LeitorPonto } from "../components/LeitorQR";
import { InstallBanner } from "../components/InstallBanner";
import capaA from "../assets/capas/intervalo-371.webp";
import capaB from "../assets/capas/conexao-898-809.webp";
import capaC from "../assets/capas/mapa-operacao.webp";
import capaD from "../assets/capas/consulta-passageiro.webp";

// Página de apresentação. Segue a estrutura e o ritmo visual do salte.app
// (hero que vira cartão ao rolar, faixa de módulos, cartões com meio-tom,
// bloco azul com print do produto), com marca, textos e imagens próprios.

const token = import.meta.env.VITE_MAPBOX_TOKEN as string | undefined;
const map = (style: string, lon: number, lat: number, zoom: number, w: number, h: number, pitch = 0) =>
  token ? `https://api.mapbox.com/styles/v1/mapbox/${style}/static/${lon},${lat},${zoom},0,${pitch}/${w}x${h}@2x?logo=false&attribution=false&access_token=${token}` : "";

const IMG = {
  hero: map("dark-v11", -43.235, -22.905, 12.2, 1280, 800, 40),
  pillA: map("streets-v12", -43.2683, -22.8946, 15.6, 160, 90),
  pillB: map("satellite-streets-v12", -43.1729, -22.9519, 14.2, 160, 90),
  qA: map("light-v11", -43.2683, -22.8946, 15, 500, 500),
  qB: map("satellite-streets-v12", -43.1565, -22.9496, 13.6, 232, 232),
  qC: map("streets-v12", -43.6853, -22.9177, 14.2, 600, 520),
  qD: map("satellite-streets-v12", -43.2096, -22.9519, 13.2, 680, 880),
  qE: map("light-v11", -43.235, -22.905, 12.4, 1160, 660, 45),
};

const FAIXA: [string, string][] = [
  ["pulse", "Vigia 24 horas"], ["warn", "Intervalo anormal"], ["swap", "Conexão em risco"], ["bus", "Previsão de chegada"],
  ["search", "Investigação"], ["check", "Aprovação"], ["pin", "Aviso no ponto"], ["doc", "Trilha de evidências"],
  ["route", "Feed GTFS-Realtime"], ["play", "Replay"], ["map", "Mapa da linha"], ["inbox", "Fila priorizada"],
];

const ROLO = [
  { t: "Sugerir aviso no ponto Malafaia", s: "Linha 371 · intervalo de 12 min", ok: true },
  { t: "Confirmar conexão 898 → 809", s: "Estação Santa Cruz · 11:06", vez: true },
  { t: "Arquivar alerta da linha 629", s: "Sinal voltou · falso alarme" },
];

const FEATS = [
  { icon: "pulse", t: "Vigia da rede", d: "Confere todas as linhas a cada ciclo e abre um caso só quando algo foge do normal." },
  { icon: "search", t: "Investigação por IA", d: "Separa ônibus que faltou de GPS que falhou, consultando os dados com ferramentas." },
  { icon: "pin", t: "Aviso no ponto", d: "O aviso aprovado aparece na página de cada ponto afetado, aberta pelo QR code." },
  { icon: "doc", t: "Tudo auditável", d: "Você vê o que a IA consultou, por que decidiu assim e quem aprovou." },
];

const TABS = [
  { id: "op", t: "Operação", d: "Do alerta à decisão sem trocar de tela: fila priorizada, mapa da linha, investigação dos agentes e aprovação do aviso, no mesmo lugar." },
  { id: "pa", t: "Passageiro", d: "A página do ponto mostra os avisos aprovados e se atualiza sozinha. Aberta pelo QR code, sem instalar nada." },
  { id: "da", t: "Dados", d: "GPS e trajetos da SMTR cruzados em tempo real, usando só o que já tinha chegado em cada instante." },
  { id: "au", t: "Auditoria", d: "Concordância entre IA e operador, histórico de decisões e casos arquivados que podem ser reabertos." },
];

const NUMS = [
  { icon: "bus", n: "3 mi", u: "passageiros", d: "por dia no transporte municipal do Rio." },
  { icon: "pin", n: "7.490", u: "pontos", d: "de ônibus cobertos pelo GTFS da SMTR." },
  { icon: "pulse", n: "~1", u: "caso por minuto", d: "de intervalo anormal num sábado de manhã." },
];

const FONTES = ["bus", "route", "pin", "map", "doc", "pulse", "search", "swap"];

const PASSOS = [
  { t: "Replay", s: "Hoje" },
  { t: "Piloto com a SMTR", s: "Próximo passo" },
  { t: "Feed público", s: "Google Maps e Moovit" },
  { t: "Rede inteira", s: "Ônibus, BRT e VLT" },
];

const CONF = [
  { icon: "pulse", t: "Regra causal do GPS", d: "Nenhuma previsão usa um registro que ainda não tinha chegado no instante simulado." },
  { icon: "check", t: "Humano aprova", d: "Aviso público nunca sai sem a decisão de uma pessoa da equipe." },
  { icon: "search", t: "Segundo modelo revisa", d: "Quem avalia o alerta não é o mesmo modelo que o encontrou." },
  { icon: "doc", t: "Trilha registrada", d: "Cada consulta da investigação fica guardada e pode ser conferida." },
];

const FAQ = [
  { q: "De onde vêm os dados?", a: "Do GPS dos ônibus e do GTFS planejado, ambos publicados pela SMTR, da Prefeitura do Rio." },
  { q: "A IA publica avisos sozinha?", a: "Não. Ela investiga e sugere. Só arquiva sozinha falsos alarmes com certeza alta, e qualquer aviso público passa pela aprovação de uma pessoa." },
  { q: "Isso aparece no Google Maps?", a: "O aviso é gerado no formato GTFS-Realtime, que esses apps leem. A publicação depende da conta da SMTR." },
  { q: "Funciona com dado ao vivo?", a: "A demonstração roda em replay de dados reais. O mesmo motor lê o feed em tempo real da SMTR." },
  { q: "Sabe quantas pessoas estão esperando?", a: "Não. Os dados registram passagens de ônibus, não passageiros. Por isso falamos em pontos afetados." },
  { q: "Como eu vejo a Urca funcionando?", a: "Abra a Central, entre no caso da linha 371 no Malafaia e acompanhe a investigação até aprovar o aviso." },
];

const CASOS = [
  { t: "Intervalo na 371", d: "Malafaia ficou 12 minutos sem ônibus, contra 5 de normal.", to: "/caso/371-malafaia", c: "a", img: capaA },
  { t: "Conexão 898 → 809", d: "Quem vem da 898 perde a 809 por 1min25s em Santa Cruz.", to: "/caso/898-809-santa-cruz", c: "b", img: capaB },
  { t: "Mapa da operação", d: "O trecho sem ônibus, o próximo a chegar e o último que passou.", to: "/mapa", c: "c", img: capaC },
  { t: "Consulta do passageiro", d: "A página do ponto com o aviso aprovado pela equipe.", to: "/ponto/3053O00008C0", c: "d", img: capaD },
];

function Forma({ src, kind }: { src?: string; kind?: "chave" }) {
  if (kind === "chave") return <span className="forma chave" aria-hidden="true"><b><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2" /><circle cx="12" cy="19" r="2" /><circle cx="5" cy="12" r="2" /><circle cx="19" cy="12" r="2" /><circle cx="7" cy="7" r="1.5" /><circle cx="17" cy="7" r="1.5" /><circle cx="7" cy="17" r="1.5" /><circle cx="17" cy="17" r="1.5" /></svg></b><i /></span>;
  return <span className="forma" aria-hidden="true">{src ? <img src={src} alt="" /> : null}<i /></span>;
}

export function Landing() {
  const [tab, setTab] = useState("op");
  const [scan, setScan] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const cur = TABS.find((t) => t.id === tab)!;
  return (
    <div className="lp">
      {scan ? <LeitorPonto onFechar={() => setScan(false)} /> : null}
      <InstallBanner />
      <div className="hero-palco">
        <section className="hero">
          <div className="hero-camada">{IMG.hero ? <img src={IMG.hero} alt="" /> : null}</div>
          <div className="hero-veu" />
          <div className="hero-halftone" />
          <div className="hero-brilho" />
          <header className="hero-nav">
            <a href="#topo" className="hero-logo" aria-label="Urca, início"><img src={logo} alt="Urca" /></a>
            <nav aria-label="Seções"><a href="#agentes"><Icon name="map" size={14} /> Urca OS <Icon name="down" size={11} /></a><a href="#plataforma">Plataforma</a><a href="#perguntas">Perguntas</a></nav>
            <div className="hero-acoes"><Link to="/ponto">Sou passageiro</Link><button className="hero-scan" onClick={() => setScan(true)} aria-label="Escanear QR do ponto" title="Escanear QR do ponto"><Icon name="qr" size={16} /></button><Link to="/central" className="bt branco">Abrir a Central</Link></div>
          </header>
          <div className="hero-corpo" id="topo">
            <h1>A operação dos <Forma src={IMG.pillA} /> ônibus<br />do Rio <Forma src={IMG.pillB} /> no piloto<br /><Forma kind="chave" /> automático.</h1>
            <p>Os agentes da Urca vigiam as linhas, investigam cada falha e entregam o aviso pronto para a equipe aprovar.</p>
            <Link to="/central" className="bt branco">Ver a demonstração</Link>
          </div>
          <div className="hero-faixa">
            <div className="hero-faixa-trilho">
              {[...FAIXA, ...FAIXA].map(([i, t], k) => <span key={k} aria-hidden={k >= FAIXA.length}><b><Icon name={i} size={14} /></b>{t}</span>)}
            </div>
          </div>
        </section>
      </div>

      <main className="lp-corpo">
        <section className="sec cinza" id="agentes">
          <div className="caixa">
            <div className="topo-dividido">
              <h2>Agentes da Urca trabalhando<br />em toda a operação</h2>
              <p>Vigiam, investigam, revisam e avisam. Com a autonomia que a Prefeitura definir e a equipe supervisionando.</p>
            </div>
            <div className="ia-grade">
              <div className="ia-cartao arte">
                <div className="ia-halftone" />
                <div className="ia-tela">
                  <div className="ia-mapa">{IMG.qA ? <img src={IMG.qA} alt="" /> : null}</div>
                  <div className="ia-conversa">
                    <div className="msg"><span className="badge-s">371</span>Malafaia está há 12 min sem ônibus. O normal é 5.</div>
                    <div className="passo"><Icon name="check" size={12} stroke={2.6} /><code>onibus_da_linha</code> 28 com sinal</div>
                    <div className="passo"><Icon name="check" size={12} stroke={2.6} /><code>onibus_sem_tracado</code> nenhum perto</div>
                    <div className="passo"><span className="giro" /><code>idade_do_sinal</code> consultando…</div>
                    <div className="msg eu">O intervalo é real. Aviso pronto para aprovar.</div>
                  </div>
                </div>
                <div className="ia-legenda"><h3>Investigação por IA</h3><p>Confere se faltou ônibus ou se foi falha de GPS antes de sugerir qualquer aviso.</p></div>
              </div>
              <div className="ia-cartao cinzento">
                <div className="ia-rolo">
                  {ROLO.map((r) => (
                    <div key={r.t} className={"rolo" + (r.vez ? " vez" : "")}>
                      <span className="rolo-ic"><Icon name="pulse" size={12} /></span>
                      {r.ok ? <span className="rolo-ok"><Icon name="check" size={10} stroke={3} /> Aprovado</span> : null}
                      {r.vez ? <span className="rolo-aprovar">Aprovar</span> : null}
                      <b>{r.t}</b><small>{r.s}</small>
                    </div>
                  ))}
                </div>
                <div className="ia-legenda"><h3>Sua equipe no controle</h3><p>Nada é publicado sem a equipe aprovar.</p></div>
              </div>
            </div>
            <div className="colunas">
              {FEATS.map((f) => <div key={f.t}><b className="ic"><Icon name={f.icon} size={15} /></b><h3>{f.t}</h3><p>{f.d}</p></div>)}
            </div>
          </div>
        </section>

        <section className="sec branco frase-sec">
          <div className="caixa estreita">
            <h2 className="frase">A Urca executa, <Forma src={IMG.pillA} /> sua equipe <Forma kind="chave" /><Forma src={IMG.pillB} /> decide, sempre.</h2>
          </div>
        </section>

        <section className="modulos-secao" id="plataforma">
          <div className="modulos-fundo" />
          <div className="modulos-halftone" />
          <div className="modulos-pontos" />
          <div className="modulos-brilho" />
          <div className="modulos">
            <div className="modulos-coluna">
              <h2>Uma central para<br />detectar, investigar<br />e avisar</h2>
              <div className="modulos-abas" role="tablist">
                {TABS.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>{t.t}</button>)}
              </div>
              <p>{cur.d}</p>
              <Link to="/central" className="bt branco">Abrir a Central</Link>
            </div>
          </div>
          <div className="modulos-palco"><img className="modulos-tela" src={shot} alt="Tela de mapa da Central da Urca com a linha 371" /></div>
        </section>

        <section className="sec branco numeros-sec">
          <div className="caixa">
            <h2 className="pequeno">A Urca em números</h2>
            <div className="numeros">
              {NUMS.map((n) => (
                <div key={n.u} className="numero"><div className="numero-moldura" /><b className="ic-sm"><Icon name={n.icon} size={14} /></b><p className="numero-valor"><strong>{n.n}</strong> {n.u}</p><p className="numero-desc">{n.d}</p></div>
              ))}
            </div>
            <p className="nota">Passageiros: Desafio Rio 2025 (SMTR). Pontos: GTFS da SMTR. Casos por minuto: medido nos sábados de 07, 14 e 21/11/2026, das 10h às 11h30.</p>
          </div>
        </section>

        <section className="sec branco migracao">
          <div className="caixa centro">
            <h2>Começa com o replay.<br />Cresce para a rede inteira.</h2>
            <Link to="/central" className="bt azul">Ver a demonstração</Link>
            <div className="migracao-logos">
              <div className="migracao-trilha"><div className="migracao-esteira">
                {[...FONTES, ...FONTES, ...FONTES].map((f, k) => <span key={k} className="migracao-logo"><Icon name={f} size={30} stroke={1.8} /></span>)}
              </div></div>
              <span className="migracao-marca"><img src={symbol} alt="" /></span>
            </div>
            <div className="migracao-linha">
              {PASSOS.map((p, i) => (
                <div key={p.t} className={"migracao-passo p" + i}><div className="migracao-trilho">{i === 0 ? <><span className="migracao-brilho" /><span className="migracao-fio" /></> : null}<span className={"migracao-no" + (i === 3 ? " fim" : "")} /></div><b>{p.t}</b><span>{p.s}</span></div>
              ))}
            </div>
            <p className="nota">O mesmo motor que roda a demonstração lê o feed em tempo real da SMTR.</p>
          </div>
        </section>

        <section className="sec cinza">
          <div className="caixa">
            <h2>Confiança em<br />cada decisão</h2>
            <div className="colunas" style={{ marginTop: 56 }}>
              {CONF.map((f) => <div key={f.t}><b className="ic"><Icon name={f.icon} size={15} /></b><h3>{f.t}</h3><p>{f.d}</p></div>)}
            </div>
          </div>
        </section>

        <section className="cuidado">
          <div className="cuidado-quadros" aria-hidden="true">
            {(["a", "b", "c", "d", "e"] as const).map((k) => {
              const src = { a: IMG.qA, b: IMG.qB, c: IMG.qC, d: IMG.qD, e: IMG.qE }[k];
              return <div key={k} className={"cuidado-quadro q" + k}>{src ? <img src={src} alt="" /> : null}<i className="cuidado-brilho" /></div>;
            })}
          </div>
          <div className="cuidado-texto">
            <h2>Você cuida da cidade.<br />A Urca cuida da operação.</h2>
            <p>Com a autonomia que você definir<br />e a sua equipe supervisionando.</p>
            <Link to="/central" className="bt azul">Ver a demonstração</Link>
          </div>
        </section>

        <section className="sec branco" id="perguntas">
          <div className="caixa faq">
            <h2>Perguntas<br />frequentes</h2>
            <div>
              {FAQ.map((f, i) => (
                <div key={f.q} className="faq-item">
                  <button onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>{f.q}<span className={"mais" + (open === i ? " on" : "")}><Icon name="plus" size={15} /></span></button>
                  {open === i ? <p>{f.a}</p> : null}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="sec cinza">
          <div className="caixa">
            <div className="topo-dividido baixo"><h2>Veja a Urca em ação</h2><Link to="/casos" className="bt contorno">Ver todos</Link></div>
            <div className="blog">
              {CASOS.map((c) => (
                <Link key={c.t} to={c.to} className="blog-item">
                  <span className={"blog-capa " + c.c} style={{ backgroundImage: `url(${c.img})` }}><span>{c.t}</span></span>
                  <b>{c.d}</b>
                </Link>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="rodape">
        <div className="caixa rodape-linha">
          <img src={logoAzul} alt="Urca" />
          <span>Builders Day 1565 × Taicor · Dados: SMTR, Prefeitura do Rio de Janeiro</span>
        </div>
      </footer>
    </div>
  );
}

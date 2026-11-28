import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { listAlerts, USING_MOCK } from "../api/client";
import type { Alert } from "../api/types";
import logo from "../assets/urca-logo-azul.svg";
import symbol from "../assets/urca-symbol-azul.svg";
import { Avatar } from "../components/Avatar";
import { Icon } from "../components/Icon";
import { Shell } from "../components/Shell";
import {
  CONFIG_PADRAO, convidar, entrar, lerConfig, salvarPerfil, trocarSenha, mudarPapel, PAPEIS, remover, salvarConfig,
  useEquipe, useSessao, type Config, type Papel,
} from "../conta";
import { TOUR_QUERY_PARAM, TOUR_QUERY_VALUE } from "../feature/onboarding-tour/constants";
import { isTourCompleted } from "../feature/onboarding-tour/tourStore";
import { usePedidos } from "../pedidos";
import { useQr } from "../qr";

function withTutorial(path: string): string {
  if (isTourCompleted()) return path;
  try {
    const url = new URL(path, window.location.origin);
    url.searchParams.set(TOUR_QUERY_PARAM, TOUR_QUERY_VALUE);
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    const join = path.includes("?") ? "&" : "?";
    return `${path}${join}${TOUR_QUERY_PARAM}=${TOUR_QUERY_VALUE}`;
  }
}

// ---------- Login ----------
export function Login() {
  const sessao = useSessao();
  const [params] = useSearchParams();
  const go = useNavigate();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [ver, setVer] = useState(false);
  const [lembrar, setLembrar] = useState(true);
  const [aviso, setAviso] = useState("");
  const [entrando, setEntrando] = useState<"" | "conferindo" | "abrindo">("");
  const next = params.get("next") || "/central";
  if (sessao && !entrando) return <Navigate to={withTutorial(next)} replace />;
  const ok = /.+@.+\..+/.test(email) && senha.length > 0;
  if (entrando === "abrindo") return (
    <div className="lg-abrindo"><img src={symbol} alt="" /><b>Abrindo a Central</b><span className="lg-barra"><i /></span></div>
  );
  const nomeDe = (e: string) => e.split("@")[0].split(/[._-]/).filter(Boolean).map((x) => x[0].toUpperCase() + x.slice(1)).join(" ");
  return (
    <div className="lg pagina-in">
      <div className="lg-card">
        <div className="lg-lado">
          <form className="lg-form" onSubmit={async (e) => {
            e.preventDefault(); if (!ok || entrando) return;
            const em = email.trim().toLowerCase();
            setAviso(""); setEntrando("conferindo");
            const espera = new Promise((r) => setTimeout(r, 450)); // tempo mínimo para o retorno visual não piscar
            const certo = await entrar(nomeDe(em), em, senha);
            await espera;
            if (!certo) { setEntrando(""); return setAviso("E-mail ou senha incorretos."); }
            setEntrando("abrindo");
            setTimeout(() => go(withTutorial(next), { replace: true }), 650);
          }}>
            <img src={logo} alt="Urca" className="lg-logo" />
            <h1>Bem-vindo de volta</h1>
            <p className="lg-sub">Entre com os dados da sua conta.</p>
            <label className="lg-campo"><span>E-mail</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Digite seu e-mail" autoComplete="email" autoFocus /></label>
            <label className="lg-campo"><span>Senha</span>
              <span className="lg-senha">
                <input type={ver ? "text" : "password"} value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="Digite sua senha" autoComplete="current-password" />
                <button type="button" onClick={() => setVer((v) => !v)} aria-label={ver ? "Esconder senha" : "Mostrar senha"}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />{ver ? null : <path d="M4 4l16 16" />}
                  </svg>
                </button>
              </span>
            </label>
            <div className="lg-linha">
              <label className="lg-check"><input type="checkbox" checked={lembrar} onChange={(e) => setLembrar(e.target.checked)} />Lembrar por 30 dias</label>
              <button type="button" className="lg-link" onClick={() => setAviso("Peça a redefinição ao supervisor da sua equipe.")}>Esqueci a senha</button>
            </div>
            <button className="lg-entrar" disabled={!ok || !!entrando}>{entrando ? <><span className="giro-b" />Entrando…</> : "Entrar"}</button>
            <button type="button" className="lg-social" onClick={() => setAviso(USING_MOCK ? "Entrada com a conta da Prefeitura fica disponível com a API ligada." : "Redirecionando para a conta da Prefeitura…")}>
              <img src={symbol} alt="" />Entrar com a conta da Prefeitura
            </button>
            {aviso ? <p className="lg-aviso" role="status">{aviso}</p> : null}
            {USING_MOCK ? <p className="lg-nota">Demonstração: no primeiro acesso qualquer senha entra. Depois de definir a senha em Meu perfil, ela passa a valer neste navegador.</p> : null}
          </form>
        </div>
        <div className="lg-arte" aria-hidden="true"><i /></div>
      </div>
    </div>
  );
}

// ---------- Equipe ----------
export function Equipe() {
  const lista = useEquipe();
  const eu = useSessao();
  const [email, setEmail] = useState("");
  const [papel, setPapel] = useState<Papel>("operador");
  const [msg, setMsg] = useState("");
  const podeGerir = eu?.papel === "supervisor";
  return (
    <Shell title="Equipe">
      <div className="page"><div className="col wide">
        <h1 className="h1">Equipe</h1>
        <p className="qr-sub">Quem pode ver casos, aprovar avisos e mudar as configurações.</p>
        <div className="ped-card" style={{ marginTop: 16 }}>
          <h2>Convidar pessoa</h2>
          {podeGerir ? (
            <form className="convite" onSubmit={(e) => { e.preventDefault(); if (!/.+@.+\..+/.test(email)) return; setMsg(convidar(email.trim().toLowerCase(), papel) ? `Convite registrado para ${email}.` : "Essa pessoa já está na equipe."); setEmail(""); }}>
              <label className="field" style={{ flex: 1, minWidth: 0 }}><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="e-mail institucional" /></label>
              <select value={papel} onChange={(e) => setPapel(e.target.value as Papel)} className="sel">{PAPEIS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
              <button className="btn primary" style={{ height: 30 }}>Convidar</button>
            </form>
          ) : <p className="empty">Só supervisores convidam pessoas e mudam papéis.</p>}
          {msg ? <small style={{ color: "var(--muted)" }}>{msg}{USING_MOCK ? " Na demonstração nenhum e-mail é enviado." : ""}</small> : null}
        </div>
        <div className="table-wrap" style={{ marginTop: 14 }}><table className="grid">
          <thead><tr><th>Pessoa</th><th>Papel</th><th>Situação</th><th><span className="sr">Ações</span></th></tr></thead>
          <tbody>{lista.map((p) => (
            <tr key={p.email}>
              <td><span className="pessoa"><Avatar nome={p.nome} foto={p.foto} /><span><strong>{p.nome}{p.email === eu?.email ? " (você)" : ""}</strong><small>{p.email}</small></span></span></td>
              <td>{podeGerir ? <select className="sel" value={p.papel} onChange={(e) => mudarPapel(p.email, e.target.value as Papel)}>{PAPEIS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select> : PAPEIS.find((x) => x.id === p.papel)?.label}</td>
              <td><span className={"pill-s " + (p.status === "ativo" ? "green" : "amber")}><i />{p.status === "ativo" ? "Ativo" : "Convite pendente"}</span></td>
              <td>{podeGerir && p.email !== eu?.email ? <button className="btn danger" onClick={() => remover(p.email)}>Remover</button> : null}</td>
            </tr>
          ))}</tbody>
        </table></div>
        <div className="papeis">{PAPEIS.map((p) => <div key={p.id}><b>{p.label}</b><small>{p.desc}</small></div>)}</div>
      </div></div>
    </Shell>
  );
}

// ---------- Configurações ----------
function Chave({ on, onChange, travada }: { on: boolean; onChange?: (v: boolean) => void; travada?: boolean }) {
  return <button type="button" role="switch" aria-checked={on} disabled={travada} className={"chave" + (on ? " on" : "")} onClick={() => onChange?.(!on)}><i /></button>;
}

export function Configuracoes() {
  const eu = useSessao();
  const [c, setC] = useState<Config>(lerConfig());
  const [salvo, setSalvo] = useState(false);
  const pode = eu?.papel === "supervisor";
  const set = (p: Partial<Config>) => { setC((x) => ({ ...x, ...p })); setSalvo(false); };
  return (
    <Shell title="Configurações">
      <div className="page"><div className="col">
        <h1 className="h1">Configurações</h1>
        {!pode ? <p className="qr-note"><Icon name="warn" size={12} />Só supervisores mudam as configurações. Você pode consultar.</p> : null}
        <fieldset className="cfg" disabled={!pode}>
          <section><h2>Vigia</h2>
            <div className="cfg-row"><span><b>Abrir caso quando o intervalo passar de</b><small>Vezes o intervalo normal da linha naquele ponto.</small></span>
              <span className="cfg-num"><input type="range" min={1.5} max={5} step={0.1} value={c.limiar} onChange={(e) => set({ limiar: Number(e.target.value) })} /><b>{c.limiar.toFixed(1).replace(".", ",")}×</b></span></div>
            <div className="cfg-row"><span><b>E pelo menos</b><small>Minutos sem passar ônibus, para não abrir caso em linha muito frequente.</small></span>
              <span className="cfg-num"><input type="range" min={3} max={30} step={1} value={c.minimoMin} onChange={(e) => set({ minimoMin: Number(e.target.value) })} /><b>{c.minimoMin} min</b></span></div>
          </section>
          <section><h2>Autonomia dos agentes</h2>
            <div className="cfg-row"><span><b>Supervisor arquiva falso alarme sozinho</b><small>Quando o Investigador e o Revisor concluem que foi falha de GPS.</small></span><Chave on={c.autoArquivar} onChange={(v) => set({ autoArquivar: v })} /></div>
            <div className="cfg-row"><span><b>Certeza mínima para arquivar sozinho</b><small>Abaixo disso, o caso vai para a equipe decidir.</small></span>
              <span className="cfg-num"><input type="range" min={70} max={99} step={1} value={c.certeza} disabled={!c.autoArquivar} onChange={(e) => set({ certeza: Number(e.target.value) })} /><b>{c.certeza}%</b></span></div>
            <div className="cfg-row trava"><span><b>Aviso público sempre exige aprovação humana</b><small>Regra fixa: nenhum agente publica aviso sozinho.</small></span><Chave on travada /></div>
          </section>
          <section><h2>Avisos</h2>
            <div className="cfg-row"><span><b>Retirar o aviso quando o ônibus passar</b><small>O aviso some do ponto assim que o GPS mostra o ônibus chegando.</small></span><Chave on={c.retirarAoPassar} onChange={(v) => set({ retirarAoPassar: v })} /></div>
            <div className="cfg-row"><span><b>Sugerir aviso nos pontos seguintes do mesmo sentido</b><small>Quem espera mais adiante também é afetado pelo intervalo.</small></span><Chave on={c.pontosSeguintes} onChange={(v) => set({ pontosSeguintes: v })} /></div>
          </section>
          <section><h2>Página do ponto</h2>
            <div className="cfg-row"><span><b>Mostrar o "Pergunte à Urca"</b><small>Botão de perguntas para o passageiro na página aberta pelo QR.</small></span><Chave on={c.chatNoPonto} onChange={(v) => set({ chatNoPonto: v })} /></div>
          </section>
        </fieldset>
        <div className="cfg-acoes">
          <button className="btn primary" disabled={!pode} onClick={() => { salvarConfig(c); setSalvo(true); }}>Salvar</button>
          <button className="btn" disabled={!pode} onClick={() => { setC(CONFIG_PADRAO); setSalvo(false); }}>Voltar ao padrão</button>
          {salvo ? <small>Salvo. O limiar do Vigia já vale para a lista de casos.</small> : null}
        </div>
      </div></div>
    </Shell>
  );
}

// ---------- Uso ----------
export function Uso() {
  const [alerts, setAlerts] = useState<Alert[] | null>(null);
  const pedidos = usePedidos();
  const { codes, scans } = useQr();
  const equipe = useEquipe();
  useEffect(() => { listAlerts().then(setAlerts).catch(() => setAlerts([])); }, []);
  const lista = useMemo(() => alerts ?? [], [alerts]);
  const n = useMemo(() => {
    const alerts = lista;
    const aprov = alerts.filter((a) => a.status === "approved").length;
    const rej = alerts.filter((a) => a.status === "rejected").length;
    return { casos: alerts.length, aprov, rej, pend: alerts.length - aprov - rej, concord: aprov + rej ? Math.round((aprov / (aprov + rej)) * 100) : null };
  }, [lista]);
  const porLinha = useMemo(() => {
    const m = new Map<string, { casos: number; aprov: number; naoPassou: number }>();
    lista.forEach((a) => { const x = m.get(a.line) ?? { casos: 0, aprov: 0, naoPassou: 0 }; x.casos++; if (a.status === "approved") x.aprov++; m.set(a.line, x); });
    pedidos.filter((p) => p.kind === "nao-passou" && p.line).forEach((p) => { const x = m.get(p.line!) ?? { casos: 0, aprov: 0, naoPassou: 0 }; x.naoPassou++; m.set(p.line!, x); });
    return [...m.entries()].sort((a, b) => b[1].casos + b[1].naoPassou - (a[1].casos + a[1].naoPassou));
  }, [lista, pedidos]);
  if (!alerts) return (
    <Shell title="Uso"><div className="page"><div className="col wide">
      <h1 className="h1">Uso</h1>
      <div className="qr-kpis">{[0, 1, 2, 3].map((i) => <div key={i} className="skel" style={{ height: 70 }} aria-hidden="true" />)}</div>
      <div className="qr-kpis">{[0, 1, 2, 3].map((i) => <div key={i} className="skel" style={{ height: 70 }} aria-hidden="true" />)}</div>
      {[0, 1, 2].map((i) => <div key={i} className="skel skel-row" aria-hidden="true" />)}
    </div></div></Shell>
  );
  return (
    <Shell title="Uso">
      <div className="page"><div className="col wide">
        <h1 className="h1">Uso</h1>
        <p className="qr-sub">O que a Urca e a equipe fizeram até agora.</p>
        <div className="qr-kpis">
          <div><small>Casos abertos pelo Vigia</small><b>{n.casos}</b></div>
          <div><small>Avisos publicados</small><b>{n.aprov}</b></div>
          <div><small>Rejeitados pela equipe</small><b>{n.rej}</b></div>
          <div><small>Concordância IA × equipe</small><b>{n.concord === null ? "sem decisões" : `${n.concord}%`}</b></div>
        </div>
        <div className="qr-kpis">
          <div><small>Esperando decisão</small><b>{n.pend}</b></div>
          <div><small>Pedidos de passageiros</small><b>{pedidos.length}</b></div>
          <div><small>QR codes ativos</small><b>{codes.filter((c) => c.active).length}</b></div>
          <div><small>Acessos pelos QR</small><b>{scans.length}</b></div>
        </div>
        {USING_MOCK ? <p className="qr-note"><Icon name="warn" size={12} />Modo demonstração: números desta sessão neste navegador. Pessoas na equipe: {equipe.length}.</p> : null}
        <div className="table-wrap"><table className="grid">
          <thead><tr><th>Linha</th><th>Casos</th><th>Avisos publicados</th><th>Reportes "não passou"</th></tr></thead>
          <tbody>{porLinha.map(([l, x]) => <tr key={l}><td><strong>{l}</strong></td><td>{x.casos}</td><td>{x.aprov}</td><td>{x.naoPassou}</td></tr>)}</tbody>
        </table></div>
      </div></div>
    </Shell>
  );
}

// ---------- Meu perfil ----------
// Reduz a foto no navegador (quadrado de 192 px) antes de guardar.
function reduzir(file: File): Promise<string> {
  return new Promise((ok, erro) => {
    const img = new Image();
    img.onload = () => {
      const lado = Math.min(img.width, img.height), c = document.createElement("canvas");
      c.width = c.height = 192;
      c.getContext("2d")!.drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, 192, 192);
      URL.revokeObjectURL(img.src);
      ok(c.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => erro(new Error("Não foi possível ler a imagem."));
    img.src = URL.createObjectURL(file);
  });
}

export function Perfil() {
  const eu = useSessao();
  const [nome, setNome] = useState(eu?.nome ?? "");
  const [foto, setFoto] = useState<string | undefined>(eu?.foto);
  const [msg, setMsg] = useState("");
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [conf, setConf] = useState("");
  const [msgSenha, setMsgSenha] = useState<{ ok: boolean; t: string } | null>(null);
  if (!eu) return <Shell title="Meu perfil"><div /></Shell>;
  const mudou = nome.trim() !== eu.nome || foto !== eu.foto;
  const senhaOk = nova.length >= 8 && nova === conf && (!eu.senha || atual.length > 0);
  return (
    <Shell title="Meu perfil">
      <div className="page"><div className="col">
        <h1 className="h1">Meu perfil</h1>
        <section className="perfil-card">
          <h2>Dados pessoais</h2>
          <div className="perfil-foto">
            <Avatar nome={nome || eu.nome} foto={foto} size={72} />
            <div>
              <label className="btn">Trocar foto<input type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { setFoto(await reduzir(f)); setMsg(""); } catch (err) { setMsg((err as Error).message); } }} /></label>
              {foto ? <button className="btn" onClick={() => setFoto(undefined)}>Remover</button> : null}
              <small>JPG ou PNG. A imagem é recortada em quadrado.</small>
            </div>
          </div>
          <label className="perfil-campo"><span>Nome</span><input value={nome} onChange={(e) => { setNome(e.target.value); setMsg(""); }} /></label>
          <label className="perfil-campo"><span>E-mail</span><input value={eu.email} disabled /></label>
          <label className="perfil-campo"><span>Papel</span><input value={PAPEIS.find((p) => p.id === eu.papel)?.label ?? ""} disabled /><small>Definido pelo supervisor em Equipe.</small></label>
          <div className="perfil-acoes">
            <button className="btn primary" disabled={!mudou || nome.trim().length < 2} onClick={() => { salvarPerfil(eu.email, nome.trim(), foto); setMsg("Perfil salvo."); }}>Salvar</button>
            {msg ? <small>{msg}</small> : null}
          </div>
        </section>
        <section className="perfil-card">
          <h2>Senha</h2>
          <form onSubmit={async (e) => { e.preventDefault(); if (!senhaOk) return; const erro = await trocarSenha(eu.email, atual, nova); setMsgSenha(erro ? { ok: false, t: erro } : { ok: true, t: "Senha alterada. Ela vale no próximo login." }); if (!erro) { setAtual(""); setNova(""); setConf(""); } }}>
            {eu.senha ? <label className="perfil-campo"><span>Senha atual</span><input type="password" value={atual} onChange={(e) => setAtual(e.target.value)} autoComplete="current-password" /></label> : null}
            <label className="perfil-campo"><span>Nova senha</span><input type="password" value={nova} onChange={(e) => setNova(e.target.value)} autoComplete="new-password" /><small>Pelo menos 8 caracteres.</small></label>
            <label className="perfil-campo"><span>Confirmar nova senha</span><input type="password" value={conf} onChange={(e) => setConf(e.target.value)} autoComplete="new-password" />{conf && conf !== nova ? <small className="erro">As senhas não são iguais.</small> : null}</label>
            <div className="perfil-acoes">
              <button className="btn primary" disabled={!senhaOk}>{eu.senha ? "Alterar senha" : "Definir senha"}</button>
              {msgSenha ? <small className={msgSenha.ok ? "" : "erro"}>{msgSenha.t}</small> : null}
            </div>
          </form>
          {USING_MOCK ? <p className="qr-note" style={{ marginTop: 12, marginBottom: 0 }}><Icon name="warn" size={12} />Demonstração: guardamos só o hash da senha, neste navegador. Com a API, a senha fica no servidor da Prefeitura.</p> : null}
        </section>
      </div></div>
    </Shell>
  );
}

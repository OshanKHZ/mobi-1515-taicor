// Sessão, equipe e configurações da Central.
// No modo demonstração tudo fica no navegador (localStorage); com a API,
// login pelo e-mail institucional e estes dados vêm do servidor.
import { useSyncExternalStore } from "react";

function createStore<T>(key: string, init: () => T) {
  const evt = `urca:${key}`;
  let cache: T | undefined;
  const read = (): T => {
    if (cache !== undefined) return cache;
    try { const raw = localStorage.getItem(key); cache = raw ? (JSON.parse(raw) as T) : init(); } catch { cache = init(); }
    return cache as T;
  };
  const write = (v: T) => {
    cache = v;
    try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* sem armazenamento: só em memória */ }
    window.dispatchEvent(new Event(evt));
  };
  const subscribe = (cb: () => void) => {
    const onStorage = (e: StorageEvent) => { if (e.key === key) { cache = undefined; cb(); } };
    window.addEventListener(evt, cb);
    window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener(evt, cb); window.removeEventListener("storage", onStorage); };
  };
  const use = () => useSyncExternalStore(subscribe, read, read);
  return { read, write, use };
}

export type Papel = "supervisor" | "operador" | "leitura";
export const PAPEIS: { id: Papel; label: string; desc: string }[] = [
  { id: "supervisor", label: "Supervisor", desc: "Aprova avisos, muda configurações e gerencia a equipe" },
  { id: "operador", label: "Operador", desc: "Investiga casos e aprova ou rejeita avisos" },
  { id: "leitura", label: "Leitura", desc: "Acompanha casos e números, sem decidir" },
];
export interface Pessoa { nome: string; email: string; papel: Papel; status: "ativo" | "convidado"; desde: string; foto?: string; senha?: string } // senha = hash SHA-256, nunca o texto

const sessao = createStore<Pessoa | null>("urca.sessao.v1", () => null);
const equipe = createStore<Pessoa[]>("urca.equipe.v1", () => []);

export const useSessao = sessao.use;
export const useEquipe = equipe.use;

// O papel vem da conta: quem já está na equipe entra com o papel definido pelo
// supervisor (e um convite pendente vira ativo). Na demonstração, um e-mail
// fora da equipe entra como supervisor para poder configurar tudo.
export async function hashSenha(email: string, senha: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`urca:${email}:${senha}`));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Se a conta já tem senha definida (em Meu perfil), o login confere. Devolve false se não bater.
export async function entrar(nome: string, email: string, senha: string): Promise<boolean> {
  const ja = equipe.read().find((x) => x.email === email);
  if (ja?.senha && ja.senha !== (await hashSenha(email, senha))) return false;
  const p: Pessoa = { nome: ja && ja.status === "ativo" ? ja.nome : nome, email, papel: ja?.papel ?? "supervisor", status: "ativo", desde: ja?.desde ?? new Date().toISOString(), foto: ja?.foto, senha: ja?.senha };
  sessao.write(p);
  const lista = equipe.read().filter((x) => x.email !== email);
  equipe.write([p, ...lista]);
  return true;
}

function atualizar(email: string, mud: Partial<Pessoa>) {
  equipe.write(equipe.read().map((x) => (x.email === email ? { ...x, ...mud } : x)));
  const s = sessao.read();
  if (s?.email === email) sessao.write({ ...s, ...mud });
}
export const salvarPerfil = (email: string, nome: string, foto: string | undefined) => atualizar(email, { nome, foto });

// Troca a senha: confere a atual (se existir) e guarda só o hash da nova.
export async function trocarSenha(email: string, atual: string, nova: string): Promise<string | null> {
  const p = equipe.read().find((x) => x.email === email);
  if (p?.senha && p.senha !== (await hashSenha(email, atual))) return "A senha atual não confere.";
  atualizar(email, { senha: await hashSenha(email, nova) });
  return null;
}
export const sair = () => sessao.write(null);

export function convidar(email: string, papel: Papel) {
  if (equipe.read().some((x) => x.email === email)) return false;
  equipe.write([...equipe.read(), { nome: email.split("@")[0], email, papel, status: "convidado", desde: new Date().toISOString() }]);
  return true;
}
export function mudarPapel(email: string, papel: Papel) {
  equipe.write(equipe.read().map((x) => (x.email === email ? { ...x, papel } : x)));
  const s = sessao.read();
  if (s?.email === email) sessao.write({ ...s, papel });
}
export const remover = (email: string) => equipe.write(equipe.read().filter((x) => x.email !== email));

export interface Config {
  limiar: number; // intervalo mínimo, em vezes o normal, para o Vigia abrir caso
  minimoMin: number; // e pelo menos estes minutos sem passar
  autoArquivar: boolean; // Supervisor arquiva falso alarme sozinho
  certeza: number; // com esta certeza mínima (%)
  retirarAoPassar: boolean;
  pontosSeguintes: boolean;
  chatNoPonto: boolean;
}
export const CONFIG_PADRAO: Config = { limiar: 2, minimoMin: 8, autoArquivar: true, certeza: 90, retirarAoPassar: true, pontosSeguintes: true, chatNoPonto: true };
const config = createStore<Config>("urca.config.v1", () => CONFIG_PADRAO);
export const useConfig = config.use;
export const lerConfig = () => ({ ...CONFIG_PADRAO, ...config.read() });
export const salvarConfig = (c: Config) => config.write(c);

export const KEYS = ["urca.sessao.v1", "urca.equipe.v1", "urca.config.v1"];
export const iniciais = (nome: string) => nome.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toUpperCase()).join("");

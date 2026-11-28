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
export interface Pessoa { nome: string; email: string; papel: Papel; status: "ativo" | "convidado"; desde: string; foto?: string }

const equipe = createStore<Pessoa[]>("urca.equipe.v1", () => []);
export const useEquipe = equipe.use;

const sessionKey = "urca.demo.session";
const base = import.meta.env.VITE_API_URL ?? "";
interface Session { token: string; username: string; expires_at: string }

function session(): Session | null {
  const raw = sessionStorage.getItem(sessionKey);
  if (!raw) return null;
  const value: Session = JSON.parse(raw);
  return Date.parse(value.expires_at) > Date.now() ? value : null;
}

export const accessToken = () => session()?.token;
function subscribe(listener: () => void) {
  window.addEventListener(sessionKey, listener);
  const current = session();
  const timer = current && setTimeout(listener, Math.max(0, Date.parse(current.expires_at) - Date.now()) + 1);
  return () => { if (timer) clearTimeout(timer); window.removeEventListener(sessionKey, listener); };
}

const profiles = createStore<Record<string, { nome: string; foto?: string }>>("urca.perfis.v1", () => ({}));
export function salvarPerfil(username: string, nome: string, foto?: string) {
  profiles.write({ ...profiles.read(), [username]: { nome, foto } });
}

export function useSessao(): Pessoa | null {
  const username = useSyncExternalStore(subscribe, () => session()?.username ?? null);
  const profile = profiles.use()[username ?? ""];
  return username ? { nome: profile?.nome ?? username, foto: profile?.foto, email: username, papel: "operador", status: "ativo", desde: "" } : null;
}

export async function signIn(username: string, password: string) {
  const response = await fetch(base + "/api/auth/login", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }),
  });
  if (!response.ok) throw new Error(response.status === 401 ? "Usuário ou senha incorretos." :
    response.status === 429 ? "Muitas tentativas. Tente em um minuto." : "Login indisponível.");
  const result: Session = await response.json();
  sessionStorage.setItem(sessionKey, JSON.stringify(result));
  window.dispatchEvent(new Event(sessionKey));
}

export function clearSession() {
  sessionStorage.removeItem(sessionKey);
  window.dispatchEvent(new Event(sessionKey));
}

export async function sair() {
  const token = accessToken();
  clearSession();
  if (token) await fetch(base + "/api/auth/logout", { method: "POST", keepalive: true,
    headers: { Authorization: "Bearer " + token } }).catch(() => undefined);
}

export function convidar(email: string, papel: Papel) {
  if (equipe.read().some((x) => x.email === email)) return false;
  equipe.write([...equipe.read(), { nome: email.split("@")[0], email, papel, status: "convidado", desde: new Date().toISOString() }]);
  return true;
}
export function mudarPapel(email: string, papel: Papel) {
  equipe.write(equipe.read().map((x) => (x.email === email ? { ...x, papel } : x)));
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

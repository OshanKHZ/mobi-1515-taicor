// O que os passageiros perguntam e reportam na página do ponto.
// No modo demonstração fica no navegador (localStorage); com a API, no servidor.
import { useSyncExternalStore } from "react";

export type Kind = "proximo" | "destino" | "nao-passou" | "aviso" | "outro";
export interface Pedido { at: string; stopId: string; stopName: string; kind: Kind; text?: string; line?: string; served?: boolean; tratado?: boolean }

const KEY = "urca.pedidos.v1";
const EVT = "urca-pedidos";
let cache: Pedido[] | null = null;

function read(): Pedido[] {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(KEY) ?? "[]") as Pedido[]; } catch { cache = []; }
  if (!Array.isArray(cache)) cache = [];
  return cache;
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { cache = null; cb(); } };
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", onStorage); // pedido feito em outra aba
  return () => { window.removeEventListener(EVT, cb); window.removeEventListener("storage", onStorage); };
}

export const usePedidos = () => useSyncExternalStore(subscribe, read, read);

export function registrar(p: Omit<Pedido, "at">) {
  cache = [...read(), { ...p, at: new Date().toISOString() }];
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* sem armazenamento: fica só em memória */ }
  window.dispatchEvent(new Event(EVT));
}

export const KIND_LABEL: Record<Kind, string> = {
  proximo: "Quando chega",
  destino: "Como chegar",
  "nao-passou": "Ônibus não passou",
  aviso: "Avisos",
  outro: "Outras perguntas",
};

// Normaliza o destino digitado para agrupar ("Méier", "meier " → "meier").
export const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/\s+/g, " ");

// A Central marca como tratados os reportes de uma linha num ponto.
export function marcarTratado(line: string, stopId: string) {
  cache = read().map((p) => (p.kind === "nao-passou" && p.line === line && p.stopId === stopId ? { ...p, tratado: true } : p));
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* sem armazenamento */ }
  window.dispatchEvent(new Event(EVT));
}

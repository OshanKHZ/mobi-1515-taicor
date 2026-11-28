// QR codes dos pontos e os acessos de cada um.
// No modo demonstração tudo fica no navegador (localStorage): os acessos contam
// as aberturas da página do ponto feitas neste navegador. Com a API, os mesmos
// dados vêm do servidor e contam todos os celulares.
import { useSyncExternalStore } from "react";
import demo from "./data/demo.json";

export interface StopRef { id: string; name: string; lat: number; lon: number; lines: string[] }
export interface QrCode extends StopRef { code: string; createdAt: string; active: boolean }
export interface Scan { code: string; at: string }
interface Store { codes: QrCode[]; scans: Scan[] }

const KEY = "urca.qr.v1";
const EVT = "urca-qr";

type Geo = { stop: { lat: number; lon: number; name: string }; stops?: { id: string; name: string; lat: number; lon: number }[] };
type DemoAlert = { id: string; line: string; stop_id: string; stop_name: string };

// Catálogo de pontos: os pontos das linhas que aparecem nos casos (GTFS da SMTR).
export const STOPS: StopRef[] = (() => {
  const d = demo as unknown as { alerts: DemoAlert[]; geo: Record<string, Geo> };
  const map = new Map<string, StopRef>();
  for (const a of d.alerts) {
    const g = d.geo[a.id];
    if (!g) continue;
    const add = (id: string, name: string, lat: number, lon: number) => {
      const cur = map.get(id) ?? { id, name, lat, lon, lines: [] };
      if (!cur.lines.includes(a.line)) cur.lines.push(a.line);
      map.set(id, cur);
    };
    add(a.stop_id, a.stop_name, g.stop.lat, g.stop.lon);
    for (const s of g.stops ?? []) add(s.id, s.name, s.lat, s.lon);
  }
  return [...map.values()].sort((x, y) => x.name.localeCompare(y.name, "pt-BR"));
})();

// Primeira abertura: um QR para cada ponto que tem caso.
function seed(): Store {
  const d = demo as unknown as { alerts: DemoAlert[] };
  const codes = d.alerts
    .map((a) => STOPS.find((s) => s.id === a.stop_id))
    .filter((s): s is StopRef => !!s)
    .filter((s, i, arr) => arr.findIndex((x) => x.id === s.id) === i)
    .map((s) => ({ ...s, code: newCode(), createdAt: new Date().toISOString(), active: true }));
  return { codes, scans: [] };
}

function newCode() {
  return Math.random().toString(36).slice(2, 8);
}

let cache: Store | null = null;
function read(): Store {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? (JSON.parse(raw) as Store) : null;
  } catch {
    cache = null;
  }
  if (!cache || !cache.codes || !cache.scans) {
    // Gera os QR iniciais uma vez e salva: todas as abas usam os mesmos códigos.
    cache = seed();
    try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* sem armazenamento */ }
  }
  return cache;
}
function write(s: Store) {
  cache = s;
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* navegador sem armazenamento: segue só em memória */ }
  window.dispatchEvent(new Event(EVT));
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { cache = null; cb(); } };
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", onStorage); // acesso registrado em outra aba
  return () => { window.removeEventListener(EVT, cb); window.removeEventListener("storage", onStorage); };
}

export function useQr(): Store {
  return useSyncExternalStore(subscribe, read, read);
}

export function createCode(stop: StopRef): QrCode {
  const s = read();
  const existing = s.codes.find((c) => c.id === stop.id);
  if (existing) return existing;
  const qr: QrCode = { ...stop, code: newCode(), createdAt: new Date().toISOString(), active: true };
  write({ ...s, codes: [qr, ...s.codes] });
  return qr;
}

export function setActive(code: string, active: boolean) {
  const s = read();
  write({ ...s, codes: s.codes.map((c) => (c.code === code ? { ...c, active } : c)) });
}

export function removeCode(code: string) {
  const s = read();
  write({ codes: s.codes.filter((c) => c.code !== code), scans: s.scans.filter((x) => x.code !== code) });
}

// Chamado pela página do ponto quando ela é aberta por um QR (?qr=<código>).
export function recordScan(code: string) {
  const s = read();
  if (!s.codes.some((c) => c.code === code && c.active)) return;
  write({ ...s, scans: [...s.scans, { code, at: new Date().toISOString() }] });
}

export const qrUrl = (c: QrCode) => `${window.location.origin}/ponto/${c.id}?qr=${c.code}`;

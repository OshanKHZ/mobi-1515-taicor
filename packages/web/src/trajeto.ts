// Planejador de trajeto com as linhas que a demonstração conhece:
// a sequência de pontos de cada sentido (route-stops do engine, mais os
// trajetos dos casos). Acha o caminho direto ou com uma baldeação.
import demo from "./data/demo.json";
import { norm } from "./pedidos";
import { STOPS } from "./qr";

export interface Parada { id: string; name: string }
interface Sentido { line: string; headsign: string; stops: Parada[] }
export interface Perna { line: string; headsign: string; embarque: Parada; descida: Parada; paradas: number }
export interface Trajeto { pernas: Perna[]; total: number }

// Mesmo padrão do mock: lê do engine se o arquivo existir no build (no deploy
// que só envia packages/web ele pode faltar, e então ficam só as linhas dos casos).
const routeStops = Object.values(import.meta.glob("../../engine/cases/route-stops.json", { eager: true, import: "default" }))[0] ?? {};

const SENTIDOS: Sentido[] = (() => {
  const out: Sentido[] = [];
  const rs = routeStops as unknown as Record<string, { headsign: string; stops: { stop_id: string; stop_name: string }[] }[]>;
  for (const [line, dirs] of Object.entries(rs)) for (const d of dirs) out.push({ line, headsign: d.headsign, stops: d.stops.map((s) => ({ id: s.stop_id, name: s.stop_name })) });
  const dm = demo as unknown as { alerts: { id: string; line: string; direction: string }[]; geo: Record<string, { stops?: { id: string; name: string }[] }> };
  for (const a of dm.alerts) {
    if (out.some((s) => s.line === a.line)) continue;
    const st = dm.geo[a.id]?.stops;
    if (st?.length) out.push({ line: a.line, headsign: a.direction, stops: st.map((s) => ({ id: s.id, name: s.name })) });
  }
  return out;
})();

export const LINHAS = [...new Set(SENTIDOS.map((s) => s.line))].sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));

// Todos os pontos conhecidos, para o autocompletar (sem repetir nome).
export const PARADAS: Parada[] = (() => {
  const m = new Map<string, Parada>();
  for (const s of SENTIDOS) for (const p of s.stops) if (!m.has(norm(p.name))) m.set(norm(p.name), p);
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
})();

const mesmo = (a: Parada, b: Parada) => a.id === b.id || norm(a.name) === norm(b.name);
const casa = (p: Parada, q: string) => p.id === q || norm(p.name) === norm(q) || norm(p.name).includes(norm(q));

export function planejar(origens: string[], destino: string): Trajeto[] {
  const res: Trajeto[] = [];
  const orig = (p: Parada) => origens.some((o) => casa(p, o));
  for (const A of SENTIDOS) {
    A.stops.forEach((p, i) => {
      if (!orig(p)) return;
      // direto
      for (let k = i + 1; k < A.stops.length; k++) {
        if (casa(A.stops[k], destino)) { res.push({ pernas: [{ line: A.line, headsign: A.headsign, embarque: p, descida: A.stops[k], paradas: k - i }], total: k - i }); break; }
      }
      // uma baldeação
      for (let k = i + 1; k < A.stops.length; k++) {
        const t = A.stops[k];
        for (const B of SENTIDOS) {
          if (B.line === A.line) continue;
          const j = B.stops.findIndex((x) => mesmo(x, t));
          if (j < 0) continue;
          const m = B.stops.findIndex((x, n) => n > j && casa(x, destino));
          if (m < 0) continue;
          res.push({ pernas: [
            { line: A.line, headsign: A.headsign, embarque: p, descida: t, paradas: k - i },
            { line: B.line, headsign: B.headsign, embarque: B.stops[j], descida: B.stops[m], paradas: m - j },
          ], total: k - i + (m - j) + 10 }); // baldeação pesa como 10 pontos
        }
      }
    });
  }
  // melhores primeiro, sem repetir a mesma combinação de linhas
  const vistos = new Set<string>();
  return res.sort((a, b) => a.total - b.total).filter((t) => {
    const k = t.pernas.map((p) => `${p.line}:${norm(p.descida.name)}`).join(">");
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  }).slice(0, 3);
}

// Pontos mais próximos de uma coordenada (só os que têm posição no GTFS da demonstração).
export function pertoDe(lat: number, lon: number, n = 6) {
  const d = (a: number, b: number) => Math.hypot((a - lat) * 111320, (b - lon) * 111320 * Math.cos((lat * Math.PI) / 180));
  return STOPS.map((s) => ({ ...s, m: d(s.lat, s.lon) })).sort((a, b) => a.m - b.m).slice(0, n);
}

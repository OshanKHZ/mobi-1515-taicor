// Fila de chegada num ponto, calculada a partir do GPS (replay) e do traçado da linha.
// Para cada ônibus: posição no instante t, ponto mais próximo do traçado,
// distância que falta até o ponto e tempo estimado pela velocidade recente dele.
// É uma estimativa simples para a demonstração; o motor de previsão do time
// substitui esta conta quando a API estiver ligada.
import type { Geo, Replay } from "./api/types";
import { modoDe, type Modo } from "./modo";

export interface Line { line: string; direction: string; geo: Geo; replay: Replay }
export interface Approaching { id: string; line: string; direction: string; meters: number; seconds: number; kmh: number; pos: [number, number]; heading: number; modo: Modo }

const R = 6371000;
export function dist(a: [number, number], b: [number, number]) {
  const toRad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * toRad, dLon = (b[1] - a[1]) * toRad;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * toRad) * Math.cos(b[0] * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

export interface Prepared { line: string; direction: string; shape: [number, number][]; cum: number[]; stopIdx: number; stop: [number, number]; replay: Replay }

// Traçado com distância acumulada e o índice do ponto no traçado.
export function prepare(l: Line, stop: { lat: number; lon: number }): Prepared {
  const shape = l.geo.shape as [number, number][];
  const cum = [0];
  for (let i = 1; i < shape.length; i++) cum.push(cum[i - 1] + dist(shape[i - 1], shape[i]));
  return { line: l.line, direction: l.direction, shape, cum, stopIdx: nearest(shape, [stop.lat, stop.lon]).i, stop: [stop.lat, stop.lon], replay: l.replay };
}

function nearest(shape: [number, number][], p: [number, number]) {
  let best = { i: 0, d: Infinity };
  for (let i = 0; i < shape.length; i++) {
    const d = dist(shape[i], p);
    if (d < best.d) best = { i, d };
  }
  return best;
}

// Posição do ônibus no segundo t (relativo ao início do replay), por interpolação.
function at(p: [number, number, number][], t: number): [number, number] | null {
  if (!p.length || t < p[0][0] || t > p[p.length - 1][0]) return null;
  for (let i = 1; i < p.length; i++) {
    if (p[i][0] >= t) {
      const [t0, a0, o0] = p[i - 1], [t1, a1, o1] = p[i];
      const k = t1 === t0 ? 0 : (t - t0) / (t1 - t0);
      return [a0 + (a1 - a0) * k, o0 + (o1 - o0) * k];
    }
  }
  return null;
}

// Rumo do traçado no vértice i (graus, 0 = norte), para virar o ônibus no sentido da rota.
export function headingAt(shape: [number, number][], i: number) {
  const a = shape[Math.max(0, Math.min(i, shape.length - 2))], b = shape[Math.max(1, Math.min(i + 1, shape.length - 1))];
  const r = Math.PI / 180;
  const y = Math.sin((b[1] - a[1]) * r) * Math.cos(b[0] * r);
  const x = Math.cos(a[0] * r) * Math.sin(b[0] * r) - Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos((b[1] - a[1]) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}

const MAX_OFF = 220; // metros: mais longe que isso do traçado, o ônibus está em outro trajeto

export function queue(lines: Prepared[], t: number): Approaching[] {
  const out: Approaching[] = [];
  for (const L of lines) {
    for (const v of L.replay.vehicles) {
      const now = at(v.p as [number, number, number][], t);
      const before = at(v.p as [number, number, number][], t - 90);
      if (!now || !before) continue;
      const a = nearest(L.shape, now), b = nearest(L.shape, before);
      if (a.d > MAX_OFF || b.d > MAX_OFF) continue;
      const along = L.cum[a.i], prev = L.cum[b.i];
      const remaining = L.cum[L.stopIdx] - along;
      // Já passou do ponto, está indo no sentido contrário ou parado (garagem, terminal).
      if (remaining <= 30 || along - prev < 25) continue;
      // Velocidade média dos últimos 5 min (menos sensível a paradas em ponto e sinal).
      const far = at(v.p as [number, number, number][], t - 300);
      const f = far ? nearest(L.shape, far) : null;
      const base = f && f.d <= MAX_OFF && L.cum[f.i] <= along ? { m: along - L.cum[f.i], s: 300 } : { m: along - prev, s: 90 };
      const kmh = Math.min(28, Math.max(10, (base.m / base.s) * 3.6 || 15));
      out.push({ id: v.id, line: L.line, direction: L.direction, meters: remaining, seconds: remaining / (kmh / 3.6), kmh, pos: now, heading: headingAt(L.shape, a.i), modo: modoDe(L.line) });
    }
  }
  // Dois registros da mesma linha no mesmo lugar são o mesmo ônibus repetido no GPS.
  const uniq: Approaching[] = [];
  for (const b of out.sort((x, y) => x.seconds - y.seconds)) {
    if (!uniq.some((u) => u.line === b.line && Math.abs(u.meters - b.meters) < 40)) uniq.push(b);
  }
  return uniq;
}

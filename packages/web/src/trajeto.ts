// Planejador de trajeto com a rede inteira do GTFS da SMTR (src/data/rede.json:
// todos os pontos e a sequência de pontos de cada linha/sentido). Carrega só
// quando a página de trajeto abre. Acha o caminho direto ou com uma baldeação,
// incluindo a caminhada até o ponto de embarque.
import { norm } from "./pedidos";
import { modoDe, type Modo } from "./modo";

export interface Ponto { i: number; id: string; name: string; lat: number; lon: number }
export interface Perna { line: string; modo: Modo; headsign: string; embarque: Ponto; descida: Ponto; paradas: number; caminho: Ponto[] }
export interface Trajeto { pernas: Perna[]; ape: number; origem?: Ponto; score: number }

interface Rede { P: Ponto[]; L: { line: string; type: number; head: string; s: number[] }[]; porPonto: Map<number, [number, number][]>; porNome: Map<string, number[]> }
let rede: Promise<Rede> | null = null;

export function carregarRede(): Promise<Rede> {
  rede ??= import("./data/rede.json").then((m) => {
    const d = (m.default ?? m) as unknown as { p: [string, string, number, number][]; l: [string, number, string, number[]][] };
    const P = d.p.map(([id, name, lat, lon], i) => ({ i, id, name, lat, lon }));
    const L = d.l.map(([line, type, head, s]) => ({ line, type, head, s }));
    const porPonto = new Map<number, [number, number][]>();
    L.forEach((l, li) => l.s.forEach((pi, pos) => { const a = porPonto.get(pi) ?? []; a.push([li, pos]); porPonto.set(pi, a); }));
    const porNome = new Map<string, number[]>();
    P.forEach((p) => { const k = norm(p.name); porNome.set(k, [...(porNome.get(k) ?? []), p.i]); });
    return { P, L, porPonto, porNome };
  });
  return rede;
}

const dist = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) =>
  Math.hypot((a.lat - b.lat) * 111320, (a.lon - b.lon) * 111320 * Math.cos((a.lat * Math.PI) / 180));

export function pontosPerto(r: Rede, lat: number, lon: number, raio = 900, n = 14) {
  return r.P.map((p) => ({ p, m: dist(p, { lat, lon }) })).filter((x) => x.m <= raio).sort((a, b) => a.m - b.m).slice(0, n);
}

export function buscarPontos(r: Rede, q: string, n = 80) {
  const t = norm(q);
  if (t.length < 2) return [];
  return r.P.filter((p) => norm(p.name).includes(t) || p.id === q).slice(0, n);
}

// Quando o destino casa com vários pontos ("Recreio"), fica com o grupo mais
// concentrado no mapa (o bairro) e descarta nomes soltos longe dele, como uma
// rua com o mesmo nome em outra região.
export function agruparDestino(ps: Ponto[]): Ponto[] {
  if (ps.length < 4) return ps;
  let centro = ps[0], melhor = -1;
  for (const a of ps) { const n = ps.filter((b) => dist(a, b) < 2500).length; if (n > melhor) { melhor = n; centro = a; } }
  return ps.filter((b) => dist(centro, b) < 3500);
}

const ANDAR = 80; // metros de caminhada que "custam" um ponto de ônibus
const TROCA = 12; // uma baldeação custa como 12 pontos

export function planejar(r: Rede, origens: { p: Ponto; m: number }[], destinos: Ponto[]): Trajeto[] {
  const dest = new Set(destinos.map((d) => d.i));
  // primeira posição de destino em cada linha, depois de uma posição dada
  const destPos = (li: number, depois: number) => { const s = r.L[li].s; for (let k = depois + 1; k < s.length; k++) if (dest.has(s[k])) return k; return -1; };
  const perna = (li: number, a: number, b: number): Perna => {
    const l = r.L[li];
    const caminho = l.s.slice(a, b + 1).map((pi) => r.P[pi]);
    return { line: l.line, modo: modoDe(l.line, l.type), headsign: l.head, embarque: caminho[0], descida: caminho[caminho.length - 1], paradas: b - a, caminho };
  };
  const res: Trajeto[] = [];
  for (const o of origens) {
    for (const [li, pos] of r.porPonto.get(o.p.i) ?? []) {
      const d = destPos(li, pos);
      if (d >= 0) res.push({ pernas: [perna(li, pos, d)], ape: o.m, origem: o.p, score: d - pos + o.m / ANDAR });
      const s = r.L[li].s;
      for (let k = pos + 1; k < Math.min(s.length, pos + 70); k++) {
        const troca = r.porNome.get(norm(r.P[s[k]].name)) ?? [s[k]];
        for (const t of troca) for (const [l2, p2] of r.porPonto.get(t) ?? []) {
          if (r.L[l2].line === r.L[li].line) continue;
          const d2 = destPos(l2, p2);
          if (d2 < 0) continue;
          res.push({ pernas: [perna(li, pos, k), perna(l2, p2, d2)], ape: o.m, origem: o.p, score: k - pos + (d2 - p2) + TROCA + o.m / ANDAR });
        }
      }
    }
  }
  const vistos = new Set<string>();
  return res.sort((a, b) => a.score - b.score).filter((t) => {
    const k = t.pernas.map((p) => p.line).join(">");
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  }).slice(0, 3);
}

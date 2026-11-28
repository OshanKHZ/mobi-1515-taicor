import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { alertGeo, alertReplay, listAlerts, USING_MOCK } from "../api/client";
import { Icon } from "./Icon";
import { MODO_LABEL, type Modo } from "../modo";
import { headingAt, prepare, queue, type Approaching, type Prepared } from "../eta";

// Maquete do bairro em volta do ponto, vista de cima e inclinada, com os ônibus
// que estão vindo andando pela rota até "Você está aqui", e a fila por tempo de chegada.
// Na demonstração, o GPS real da SMTR toca no horário original (1 s = 1 s).

const token = import.meta.env.VITE_MAPBOX_TOKEN as string | undefined;
const MAX_SHOWN = 5;
const WARMUP = 120; // a conta usa a posição de 90 s antes, então começa depois disso

export const eta = (s: number) => (s < 60 ? "chegando" : `${Math.round(s / 60)} min`);
const km = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`);
const clock = (epoch: number) => new Date(epoch * 1000).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
const day = (epoch: number) => new Date(epoch * 1000).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });

// Rumo (graus) de a para b, para a câmera olhar no sentido de onde o ônibus vem.
function bearing(a: [number, number], b: [number, number]) {
  const r = Math.PI / 180;
  const y = Math.sin((b[1] - a[1]) * r) * Math.cos(b[0] * r);
  const x = Math.cos(a[0] * r) * Math.sin(b[0] * r) - Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos((b[1] - a[1]) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}

// Retângulo orientado no chão: centro, rumo, comprimento e largura em metros,
// com deslocamento opcional ao longo (dx) e de lado (dy) em relação ao rumo.
export type Part = { ring: number[][]; color: string; base: number; top: number };
export function box(c: [number, number], heading: number, len: number, wid: number, dx = 0, dy = 0): number[][] {
  const h = (heading * Math.PI) / 180;
  const mLat = 111320, mLon = 111320 * Math.cos((c[0] * Math.PI) / 180);
  const pt = (a: number, b: number) => {
    const north = a * Math.cos(h) - b * Math.sin(h), east = a * Math.sin(h) + b * Math.cos(h);
    return [c[1] + east / mLon, c[0] + north / mLat];
  };
  const [a0, a1, b0, b1] = [dx - len / 2, dx + len / 2, dy - wid / 2, dy + wid / 2];
  return [pt(a0, b0), pt(a1, b0), pt(a1, b1), pt(a0, b1), pt(a0, b0)];
}
export const fc = (parts: Part[]) => ({ type: "FeatureCollection" as const, features: parts.map((p) => ({ type: "Feature" as const, properties: { color: p.color, base: p.base, top: p.top }, geometry: { type: "Polygon" as const, coordinates: [p.ring] } })) });

// Tamanho constante na tela: u = metros por pixel no zoom atual.
export const mpp = (m: mapboxgl.Map) => (156543.03 * Math.cos((m.getCenter().lat * Math.PI) / 180)) / 2 ** m.getZoom();

// Centro do abrigo (na calçada, ao lado da rua), para prender o "Você está aqui" no telhado.
function shelterCenter(c: [number, number], hd: number, uu: number): [number, number] {
  const p = box(c, hd, 0, 0, 0, 9 * uu * 0.62)[0];
  return [p[1], p[0]];
}

type Luz = "dawn" | "day" | "dusk" | "night";
const LUZES: { id: Luz; label: string; icon: string }[] = [
  { id: "dawn", label: "Amanhecer", icon: "sun" },
  { id: "day", label: "Dia", icon: "sun" },
  { id: "dusk", label: "Entardecer", icon: "moon" },
  { id: "night", label: "Noite", icon: "moon" },
];
// Iluminação pelo horário: amanhecer 5h-7h, dia 7h-17h, entardecer 17h-19h, noite depois.
const luzDaHora = (h: number): Luz => (h >= 5 && h < 7 ? "dawn" : h >= 7 && h < 17 ? "day" : h >= 17 && h < 19 ? "dusk" : "night");

export function shelter(c: [number, number], hd: number, uu: number): Part[] {
  const u = uu * 0.62; // abrigo menor que o ônibus
  const side = 9 * u; // o abrigo fica na calçada, ao lado da rua
  return [
    { ring: box(c, hd, 26 * u, 1.2 * u, 0, side + 4 * u), color: "#cfe4ff", base: 0, top: 10 * u }, // vidro do fundo
    { ring: box(c, hd, 1.4 * u, 1.4 * u, -12 * u, side - 3.5 * u), color: "#475569", base: 0, top: 10 * u }, // colunas
    { ring: box(c, hd, 1.4 * u, 1.4 * u, 12 * u, side - 3.5 * u), color: "#475569", base: 0, top: 10 * u },
    { ring: box(c, hd, 28 * u, 10 * u, 0, side), color: "#0e7aff", base: 10 * u, top: 11.6 * u }, // teto
    { ring: box(c, hd, 20 * u, 2.4 * u, 0, side + 2 * u), color: "#94a3b8", base: 2.4 * u, top: 3.4 * u }, // banco
  ];
}

// Modelos por tipo de veículo. Só o selecionado ganha cor; os outros ficam cinza.
const CINZA = { body: "#9aa3af", glass: "#d5dae1", roof: "#7b8491" };
export function vehicle(c: [number, number], hd: number, u: number, sel: boolean, modo: Modo): Part[] {
  const cor = sel
    ? modo === "vlt" ? { body: "#f1f5f9", glass: "#0b5fd0", roof: "#0e7aff" }
    : modo === "brt" ? { body: "#0e7aff", glass: "#cfe7ff", roof: "#0b5fd0" }
    : { body: "#0e7aff", glass: "#cfe7ff", roof: "#0b5fd0" }
    : CINZA;
  const car = (len: number, dx: number, low = 0.8): Part[] => [
    { ring: box(c, hd, len, 9 * u, dx), color: cor.body, base: low * u, top: 5.5 * u },
    { ring: box(c, hd, len - 1, 8.6 * u, dx), color: cor.glass, base: 5.5 * u, top: 8.6 * u },
    { ring: box(c, hd, len, 9 * u, dx), color: cor.roof, base: 8.6 * u, top: 9.6 * u },
  ];
  const farol = (dx: number): Part => ({ ring: box(c, hd, 2 * u, 7 * u, dx), color: sel ? "#fff6c8" : "#c9ced6", base: 1.6 * u, top: 3 * u });
  if (modo === "brt") {
    // Articulado: dois módulos com a sanfona no meio.
    return [...car(22 * u, 12.5 * u), { ring: box(c, hd, 3 * u, 8 * u, 0), color: "#334155", base: 1 * u, top: 8.4 * u }, ...car(22 * u, -12.5 * u), farol(23.6 * u)];
  }
  if (modo === "vlt") {
    // Composição de três carros, mais baixa, com pantógrafo no teto.
    return [...car(17 * u, 18.5 * u, 0.4), ...car(17 * u, 0, 0.4), ...car(17 * u, -18.5 * u, 0.4),
      { ring: box(c, hd, 4 * u, 1 * u, 0), color: "#475569", base: 9.6 * u, top: 12 * u }, farol(27 * u)];
  }
  return [...car(30 * u, 0), farol(14.6 * u)];
}

function Diorama({ lines, buses, hour, selected, onSelect }: { lines: Prepared[]; buses: Approaching[]; hour: number; selected: string | null; onSelect: (id: string) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const marks = useRef(new Map<string, { m: mapboxgl.Marker; tag: HTMLElement }>());
  const L = lines[0];
  const [ready, setReady] = useState(false);
  const fit = useRef<{ id: string; at: number } | null>(null);
  const pinRef = useRef<mapboxgl.Marker | null>(null);
  const [escolha, setEscolha] = useState<Luz | null>(null); // null = segue o horário
  const luz = escolha ?? luzDaHora(hour);
  useEffect(() => {
    if (!el.current || !token || !L) return;
    mapboxgl.accessToken = token;
    // Câmera atrás do ponto, olhando para o trecho de onde os ônibus chegam (~2,5 km antes).
    let k = L.stopIdx;
    while (k > 0 && L.cum[L.stopIdx] - L.cum[k] < 2500) k--;
    const from = L.shape[k];
    const m = new mapboxgl.Map({
      container: el.current, style: "mapbox://styles/mapbox/standard", interactive: false, attributionControl: false,
      config: { basemap: { lightPreset: luzDaHora(hour), showPointOfInterestLabels: false, showTransitLabels: false } },
      center: [(L.stop[1] * 3 + from[1] * 2) / 5, (L.stop[0] * 3 + from[0] * 2) / 5], zoom: 13.7, pitch: 60, bearing: bearing(L.stop, from),
    });
    map.current = m;
    m.on("style.load", () => {
      m.addSource("models", { type: "geojson", data: fc([]) });
      lines.forEach((ln, i) => {
        const coords = ln.shape.slice(Math.max(0, ln.stopIdx - 400), ln.stopIdx + 1).map(([a, o]) => [o, a]);
        m.addSource(`r${i}`, { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } } });
        m.addLayer({ id: `r${i}-c`, type: "line", slot: "middle", source: `r${i}`, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 9, "line-emissive-strength": 1 } });
        m.addLayer({ id: `r${i}`, type: "line", slot: "middle", source: `r${i}`, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": i ? "#6eafff" : "#0e7aff", "line-width": 5, "line-emissive-strength": 1 } });
      });
      m.addLayer({ id: "models", type: "fill-extrusion", source: "models", paint: { "fill-extrusion-color": ["get", "color"], "fill-extrusion-base": ["get", "base"], "fill-extrusion-height": ["get", "top"], "fill-extrusion-opacity": 1, "fill-extrusion-emissive-strength": 0.7 } });
      setReady(true);
    });
    const pin = document.createElement("div");
    pin.className = "dio-stop";
    pin.innerHTML = "<span>Você está aqui</span><i></i>";
    pinRef.current = new mapboxgl.Marker({ element: pin, anchor: "bottom", offset: [0, -18] }).setLngLat([L.stop[1], L.stop[0]]).addTo(m);
    const store = marks.current;
    return () => { store.clear(); m.remove(); map.current = null; };
  }, [lines, L]);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    // Enquadra o ponto e o ônibus escolhido (por padrão o próximo), quando ele muda ou a cada 15 s.
    const first = buses.find((b) => b.id === selected) ?? buses[0];
    if (first && (first.id === selected || first.meters < 3500) && (!fit.current || fit.current.id !== first.id || Date.now() - fit.current.at > 15000)) {
      fit.current = { id: first.id, at: Date.now() };
      const b = new mapboxgl.LngLatBounds([L.stop[1], L.stop[0]], [L.stop[1], L.stop[0]]).extend([first.pos[1], first.pos[0]]);
      const cam = m.cameraForBounds(b, { padding: { top: 90, bottom: 50, left: 50, right: 50 }, bearing: m.getBearing(), pitch: m.getPitch() });
      if (cam?.center) m.easeTo({ center: cam.center, zoom: Math.max(11.5, Math.min(16, cam.zoom ?? 14)), duration: 1200 });
    }
    const draw = () => {
      const u = mpp(m);
      const parts = [...shelter(L.stop, headingAt(L.shape, L.stopIdx), u), ...buses.flatMap((b) => vehicle(b.pos, b.heading, u, b.id === first?.id, b.modo))];
      (m.getSource("models") as mapboxgl.GeoJSONSource | undefined)?.setData(fc(parts));
      const sc = shelterCenter(L.stop, headingAt(L.shape, L.stopIdx), u);
      pinRef.current?.setLngLat([sc[1], sc[0]]);
    };
    draw();
    m.on("zoom", draw);
    const seen = new Set<string>();
    buses.forEach((b) => {
      seen.add(b.id);
      let mk = marks.current.get(b.id);
      if (!mk) {
        const holder = document.createElement("div");
        const inner = document.createElement("div");
        inner.className = "dio-bus";
        inner.innerHTML = `<b>${b.modo === "onibus" ? "" : MODO_LABEL[b.modo] + " "}${b.line}</b><span></span>`;
        holder.appendChild(inner);
        inner.onclick = () => onSelect(b.id);
        mk = { m: new mapboxgl.Marker({ element: holder, anchor: "bottom", offset: [0, -26] }).setLngLat([b.pos[1], b.pos[0]]).addTo(m), tag: inner };
        marks.current.set(b.id, mk);
      }
      mk.m.setLngLat([b.pos[1], b.pos[0]]);
      const on = b.id === first?.id;
      mk.tag.classList.toggle("first", on);
      mk.m.getElement().style.zIndex = on ? "20" : "1"; // selecionado fica por cima dos outros
      (mk.tag.querySelector("span") as HTMLElement).textContent = eta(b.seconds);
    });
    for (const [id, mk] of marks.current) if (!seen.has(id)) { mk.m.remove(); marks.current.delete(id); }
    return () => { m.off("zoom", draw); };
  }, [buses, ready, L, selected, onSelect]);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    try { m.setConfigProperty("basemap", "lightPreset", luz); } catch { /* estilo sem iluminação */ }
  }, [luz, ready]);

  if (!token) return null;
  const atual = LUZES.find((x) => x.id === luz)!;
  const proxima = LUZES[(LUZES.indexOf(atual) + 1) % LUZES.length];
  return (
    <div className={"dio luz-" + luz}>
      <button className="dio-luz" onClick={() => setEscolha(proxima.id)} title={`Mudar para ${proxima.label.toLowerCase()}`}>
        <Icon name={atual.icon} size={13} />{atual.label}
      </button>
      <div className="dio-base" />
      <div className="dio-map" ref={el} />
      <i className="dio-cloud c1" /><i className="dio-cloud c2" />
    </div>
  );
}

export function BusQueue({ stopId, onQueue }: { stopId: string; onQueue?: (q: Approaching[]) => void }) {
  const [lines, setLines] = useState<Prepared[] | null>(null);
  const [start, setStart] = useState(0);
  const [span, setSpan] = useState(0);
  const [t, setT] = useState(0);
  const [sel, setSel] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const alerts = await listAlerts();
      const found: Prepared[] = [];
      let s = 0, e = 0;
      for (const a of alerts) {
        const geo = await alertGeo(a.id);
        if (!geo) continue;
        const stop = a.stop_id === stopId ? geo.stop : geo.stops?.find((x) => x.id === stopId);
        if (!stop) continue;
        const replay = await alertReplay(a.id);
        if (!replay) continue;
        if (found.some((f) => f.line === a.line)) continue;
        if (found.length && replay.start !== s) continue; // só junta linhas da mesma janela de GPS
        found.push(prepare({ line: a.line, direction: a.direction, geo, replay }, stop));
        s = replay.start; e = replay.end;
      }
      if (!alive) return;
      setLines(found); setStart(s); setSpan(e - s); setT(WARMUP);
    })().catch(() => alive && setLines([]));
    return () => { alive = false; };
  }, [stopId]);

  useEffect(() => {
    if (!lines?.length || !span) return;
    const id = setInterval(() => setT((x) => (x + 1 >= span ? WARMUP : x + 1)), 1000);
    return () => clearInterval(id);
  }, [lines, span]);

  const q: Approaching[] = useMemo(() => (lines?.length ? queue(lines, t) : []), [lines, t]);
  const shown = useMemo(() => q.filter((b) => b.seconds <= 3600).slice(0, MAX_SHOWN), [q]); // mais de 1 h não ajuda quem está no ponto
  useEffect(() => { onQueue?.(shown); }, [shown, onQueue]);

  if (!lines) return <div className="q3d-wrap"><div className="skel" style={{ height: 300, borderRadius: 22 }} /></div>;
  if (!lines.length) return null;

  return (
    <section className="q3d-wrap" aria-label="Próximos ônibus">
      <div className="q3d-head"><b>Próximos ônibus</b><span><i className="q3d-live" />{clock(start + t)}</span></div>
      <Diorama lines={lines} buses={shown} selected={shown.some((b) => b.id === sel) ? sel : null} onSelect={setSel} hour={Number(new Date((start + t) * 1000).toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hour12: false }))} />
      <ol className="q3d-list">
        {shown.map((b, i) => (
          <li key={b.id} className={(sel ? b.id === sel : i === 0) ? "first" : ""}>
            <button onClick={() => setSel(b.id)} aria-pressed={sel ? b.id === sel : i === 0} aria-label={`Ver no mapa o ${b.line} que chega em ${eta(b.seconds)}`}>
              <span className="q3d-n">{i + 1}º</span>
              <span className="badge">{b.line}</span>
              <span className="q3d-dir">sentido {b.direction}<small>{MODO_LABEL[b.modo]} · a {km(b.meters)}</small></span>
              <b>{eta(b.seconds)}</b>
            </button>
          </li>
        ))}
        {!shown.length ? <li className="empty-li">Nenhum ônibus destas linhas a caminho agora.</li> : null}
      </ol>
      <p className="q3d-note">Tempo estimado pela distância no trajeto e a velocidade de cada ônibus.{USING_MOCK ? ` Demonstração com o GPS real da SMTR de ${day(start)}, no horário original.` : ""}</p>
    </section>
  );
}

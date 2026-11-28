import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { alertGeo, alertReplay, listAlerts, USING_MOCK } from "../api/client";
import { prepare, queue, type Approaching, type Prepared } from "../eta";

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

function Diorama({ lines, buses }: { lines: Prepared[]; buses: Approaching[] }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const marks = useRef(new Map<string, { m: mapboxgl.Marker; tag: HTMLElement }>());
  const L = lines[0];
  useEffect(() => {
    if (!el.current || !token || !L) return;
    mapboxgl.accessToken = token;
    // Câmera atrás do ponto, olhando para o trecho de onde os ônibus chegam (~2,5 km antes).
    let k = L.stopIdx;
    while (k > 0 && L.cum[L.stopIdx] - L.cum[k] < 2500) k--;
    const from = L.shape[k];
    const m = new mapboxgl.Map({
      container: el.current, style: "mapbox://styles/mapbox/streets-v12", interactive: false, attributionControl: false,
      center: [(L.stop[1] * 3 + from[1] * 2) / 5, (L.stop[0] * 3 + from[0] * 2) / 5], zoom: 13.7, pitch: 60, bearing: bearing(L.stop, from),
    });
    map.current = m;
    m.on("style.load", () => {
      if (m.getSource("composite")) m.addLayer({ id: "b3d", type: "fill-extrusion", source: "composite", "source-layer": "building", minzoom: 13, filter: ["==", ["get", "extrude"], "true"],
        paint: { "fill-extrusion-color": "#dfe4ec", "fill-extrusion-height": ["get", "height"], "fill-extrusion-base": ["get", "min_height"], "fill-extrusion-opacity": 0.9 } });
      lines.forEach((ln, i) => {
        const coords = ln.shape.slice(Math.max(0, ln.stopIdx - 400), ln.stopIdx + 1).map(([a, o]) => [o, a]);
        m.addSource(`r${i}`, { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } } });
        m.addLayer({ id: `r${i}-c`, type: "line", source: `r${i}`, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 9 } });
        m.addLayer({ id: `r${i}`, type: "line", source: `r${i}`, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": i ? "#6eafff" : "#0e7aff", "line-width": 5 } });
      });
    });
    const pin = document.createElement("div");
    pin.className = "dio-stop";
    pin.innerHTML = "<span>Você está aqui</span><i></i>";
    new mapboxgl.Marker({ element: pin, anchor: "bottom" }).setLngLat([L.stop[1], L.stop[0]]).addTo(m);
    const store = marks.current;
    return () => { store.clear(); m.remove(); map.current = null; };
  }, [lines, L]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const seen = new Set<string>();
    buses.forEach((b, i) => {
      seen.add(b.id);
      let mk = marks.current.get(b.id);
      if (!mk) {
        const holder = document.createElement("div");
        const inner = document.createElement("div");
        inner.className = "dio-bus";
        inner.innerHTML = `<b>${b.line}</b><span></span>`;
        holder.appendChild(inner);
        mk = { m: new mapboxgl.Marker({ element: holder, anchor: "bottom" }).setLngLat([b.pos[1], b.pos[0]]).addTo(m), tag: inner };
        marks.current.set(b.id, mk);
      }
      mk.m.setLngLat([b.pos[1], b.pos[0]]);
      mk.tag.classList.toggle("first", i === 0);
      (mk.tag.querySelector("span") as HTMLElement).textContent = eta(b.seconds);
    });
    for (const [id, mk] of marks.current) if (!seen.has(id)) { mk.m.remove(); marks.current.delete(id); }
  }, [buses]);

  if (!token) return null;
  return (
    <div className="dio">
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
      <Diorama lines={lines} buses={shown} />
      <ol className="q3d-list">
        {shown.map((b, i) => (
          <li key={b.id} className={i === 0 ? "first" : ""}>
            <span className="q3d-n">{i + 1}º</span>
            <span className="badge">{b.line}</span>
            <span className="q3d-dir">sentido {b.direction}<small>a {km(b.meters)}</small></span>
            <b>{eta(b.seconds)}</b>
          </li>
        ))}
        {!shown.length ? <li className="empty-li">Nenhum ônibus destas linhas a caminho agora.</li> : null}
      </ol>
      <p className="q3d-note">Tempo estimado pela distância no trajeto e a velocidade de cada ônibus.{USING_MOCK ? ` Demonstração com o GPS real da SMTR de ${day(start)}, no horário original.` : ""}</p>
    </section>
  );
}

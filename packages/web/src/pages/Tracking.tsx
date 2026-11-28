import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { alertGeo, alertReplay, listAlerts } from "../api/client";
import { isHeadway, type Geo, type HeadwayAlert, type Replay } from "../api/types";
import { Icon } from "../components/Icon";
import { Shell } from "../components/Shell";
import { minutes } from "../format";
import { statusOf, stepsDone, STEPS } from "../state";
import { useTheme } from "../theme";

const BUS = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z"/><path d="M5 11h14"/><path d="M8 20l1-3"/><path d="M16 20l-1-3"/></svg>';
const EMPTY = { type: "FeatureCollection" as const, features: [] };
const SPEEDS = [10, 30, 60];
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const clock = (epoch: number) => new Date(epoch * 1000).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", second: "2-digit" });

type Pos = { id: string; lat: number; lon: number; age?: number };
type Bus = { marker: mapboxgl.Marker; inner: HTMLElement };

// O Mapbox posiciona o elemento do marcador com transform. Por isso o
// conteúdo estilizado vai sempre num filho, nunca no próprio elemento.
function holder(className: string, html = "") {
  const outer = document.createElement("div");
  const inner = document.createElement("div");
  inner.className = className;
  inner.innerHTML = html;
  outer.appendChild(inner);
  return { outer, inner };
}

// Posição de cada ônibus no instante t (segundos desde o início do replay).
function positionsAt(replay: Replay, t: number): Pos[] {
  const out: Pos[] = [];
  for (const v of replay.vehicles) {
    const p = v.p;
    if (t < p[0][0] - 45 || t > p[p.length - 1][0] + 90) continue;
    let k = 0;
    while (k < p.length - 1 && p[k + 1][0] <= t) k++;
    const a = p[k], b = p[Math.min(k + 1, p.length - 1)];
    const f = b[0] > a[0] ? Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))) : 0;
    out.push({ id: v.id, lat: a[1] + (b[1] - a[1]) * f, lon: a[2] + (b[2] - a[2]) * f });
  }
  return out;
}

function setupLayers(m: mapboxgl.Map, dark: boolean) {
  for (const id of ["after", "before", "gap", "stops"]) if (!m.getSource(id)) m.addSource(id, { type: "geojson", data: EMPTY });
  const round = { "line-cap": "round" as const, "line-join": "round" as const };
  const casing = dark ? "#0d0f12" : "#ffffff";
  if (m.getSource("composite") && !m.getLayer("buildings-3d")) {
    m.addLayer({
      id: "buildings-3d", type: "fill-extrusion", source: "composite", "source-layer": "building", minzoom: 14,
      filter: ["==", ["get", "extrude"], "true"],
      paint: { "fill-extrusion-color": dark ? "#2b2f36" : "#e2e5ea", "fill-extrusion-height": ["get", "height"], "fill-extrusion-base": ["get", "min_height"], "fill-extrusion-opacity": 0.75 },
    });
  }
  m.addLayer({ id: "after-casing", type: "line", source: "after", layout: round, paint: { "line-color": casing, "line-width": 8 } });
  m.addLayer({ id: "before-casing", type: "line", source: "before", layout: round, paint: { "line-color": casing, "line-width": 9 } });
  m.addLayer({ id: "after", type: "line", source: "after", layout: round, paint: { "line-color": dark ? "#3d6fb8" : "#9fcaff", "line-width": 4 } });
  m.addLayer({ id: "before", type: "line", source: "before", layout: round, paint: { "line-color": dark ? "#52a0ff" : "#0e7aff", "line-width": 5 } });
  m.addLayer({ id: "gap-glow", type: "line", source: "gap", layout: round, paint: { "line-color": "#e8672c", "line-width": 16, "line-opacity": 0.18 } });
  m.addLayer({ id: "gap", type: "line", source: "gap", layout: round, paint: { "line-color": "#e8672c", "line-width": 5, "line-dasharray": [0.4, 1.8] } });
  m.addLayer({
    id: "stops", type: "circle", source: "stops", minzoom: 11.5,
    paint: {
      "circle-radius": ["case", ["get", "affected"], 5, 3.5],
      "circle-color": ["case", ["get", "affected"], "#e8672c", dark ? "#16181c" : "#ffffff"],
      "circle-stroke-width": ["case", ["get", "affected"], 2, 1.5],
      "circle-stroke-color": ["case", ["get", "affected"], casing, dark ? "#9a9aa0" : "#7a7a80"],
    },
  });
}

export function Tracking() {
  const theme = useTheme();
  const [alerts, setAlerts] = useState<HeadwayAlert[] | null>(null);
  const [geos, setGeos] = useState<Record<string, Geo>>({});
  const [sel, setSel] = useState<string | null>(null);
  const [panel, setPanel] = useState(true);
  const [rev, setRev] = useState(0); // muda sempre que o estilo do mapa termina de carregar
  const [error, setError] = useState("");
  const [replay, setReplay] = useState<Replay | null>(null);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(30);
  const [affected, setAffected] = useState(0);
  const [info, setInfo] = useState({ nextKm: -1, hasLast: false });
  const [showReplay, setShowReplay] = useState(false);
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const pins = useRef<mapboxgl.Marker[]>([]);
  const buses = useRef(new Map<string, Bus>());
  const pinSub = useRef<HTMLElement | null>(null);
  const tRef = useRef(0);
  const token = import.meta.env.VITE_MAPBOX_TOKEN as string | undefined;
  const list = alerts ?? [];
  const cur = list.find((a) => a.id === sel) ?? null;
  const geo = sel ? geos[sel] ?? null : null;
  const span = replay ? replay.end - replay.start : 0;

  useEffect(() => {
    listAlerts()
      .then(async (all) => {
        // O mapa mostra intervalos; conexões ficam na tela do caso.
        const sorted = all.filter(isHeadway).sort((a, b) => b.gap_seconds / b.median_seconds - a.gap_seconds / a.median_seconds);
        setAlerts(sorted);
        const pairs = await Promise.all(sorted.map(async (a) => [a.id, await alertGeo(a.id)] as const));
        setGeos(Object.fromEntries(pairs.filter(([, g]) => g)) as Record<string, Geo>);
      })
      .catch((e) => { setAlerts([]); setError(String(e.message ?? e)); });
  }, []);

  // Cria o mapa uma vez. Trocar o tema recarrega o estilo e as camadas.
  useEffect(() => {
    if (!el.current || !token) return;
    const dark = theme === "dark";
    const style = `mapbox://styles/mapbox/${dark ? "dark" : "light"}-v11`;
    if (map.current) { map.current.setStyle(style); return; }
    mapboxgl.accessToken = token;
    const m = new mapboxgl.Map({ container: el.current, style, center: [-43.35, -22.9], zoom: 8.6, attributionControl: false });
    m.addControl(new mapboxgl.AttributionControl({ compact: true }), "bottom-left");
    m.addControl(new mapboxgl.NavigationControl({ visualizePitch: true }), "bottom-right");
    m.on("style.load", () => {
      setupLayers(m, document.documentElement.dataset.theme === "dark");
      setRev((r) => r + 1);
    });
    m.on("click", "stops", (e) => {
      const p = (e.features?.[0] as unknown as { properties: { name: string; affected: boolean } } | undefined)?.properties;
      if (p) new mapboxgl.Popup({ offset: 10, closeButton: false }).setLngLat(e.lngLat).setText(p.affected ? `${p.name} · dentro do trecho sem ônibus` : p.name).addTo(m);
    });
    m.on("mouseenter", "stops", () => (m.getCanvas().style.cursor = "pointer"));
    m.on("mouseleave", "stops", () => (m.getCanvas().style.cursor = ""));
    map.current = m;
  }, [token, theme]);

  useEffect(() => () => { map.current?.remove(); map.current = null; }, []);

  // Ao trocar de caso: carrega o replay e posiciona o relógio no fim (o "agora" do caso).
  useEffect(() => {
    setReplay(null); setPlaying(false); setT(0); tRef.current = 0; setShowReplay(false);
    if (!sel) return;
    let alive = true;
    alertReplay(sel).then((r) => { if (alive && r) { setReplay(r); tRef.current = r.end - r.start; setT(r.end - r.start); } });
    return () => { alive = false; };
  }, [sel]);

  // Desenha os ônibus e o trecho sem ônibus para um conjunto de posições.
  const drawBuses = (m: mapboxgl.Map, g: Geo, pos: Pos[]) => {
    const nearest = (la: number, lo: number) => { let k = 0, best = Infinity; g.shape.forEach(([a, c], i) => { const d = (a - la) ** 2 + (c - lo) ** 2; if (d < best) { best = d; k = i; } }); return k; };
    const cut = nearest(g.stop.lat, g.stop.lon);
    const idx = pos.map((v) => nearest(v.lat, v.lon));
    const coming = idx.filter((i) => i < cut);
    const next = coming.length ? Math.max(...coming) : 0;
    const gone = idx.filter((i) => i > cut);
    const last = gone.length ? Math.min(...gone) : -1;
    // distância pelo traçado entre o próximo ônibus e o ponto
    let meters = 0;
    for (let i = next; i < cut; i++) {
      const [a1, o1] = g.shape[i], [a2, o2] = g.shape[i + 1];
      meters += Math.hypot((a2 - a1) * 111320, (o2 - o1) * 111320 * Math.cos((a1 * Math.PI) / 180));
    }
    const km = coming.length ? Math.round(meters / 100) / 10 : -1;
    setInfo((v) => (v.nextKm === km && v.hasLast === last >= 0 ? v : { nextKm: km, hasLast: last >= 0 }));
    const src = (id: string) => m.getSource(id) as mapboxgl.GeoJSONSource | undefined;
    const line = (id: string, pts: [number, number][]) =>
      src(id)?.setData(pts.length > 1 ? { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: pts.map(([la, lo]) => [lo, la]) } } : EMPTY);
    line("after", g.shape.slice(cut));
    line("before", g.shape.slice(0, next + 1));
    line("gap", g.shape.slice(next, cut + 1));
    let count = 0;
    src("stops")?.setData({
      type: "FeatureCollection",
      features: (g.stops ?? []).map((s) => {
        const k = nearest(s.lat, s.lon), hit = k > next && k <= cut;
        if (hit) count++;
        return { type: "Feature" as const, properties: { name: s.name, affected: hit }, geometry: { type: "Point" as const, coordinates: [s.lon, s.lat] } };
      }),
    });
    setAffected((n) => (n === count ? n : count));
    const bearing = (k: number) => {
      const [a1, o1] = g.shape[Math.min(k, g.shape.length - 2)], [a2, o2] = g.shape[Math.min(k + 1, g.shape.length - 1)];
      return (Math.atan2((o2 - o1) * Math.cos((a1 * Math.PI) / 180), a2 - a1) * 180) / Math.PI;
    };
    const seen = new Set<string>();
    pos.forEach((v, i) => {
      seen.add(v.id);
      const isNext = idx[i] === next && coming.length > 0;
      const isLast = !isNext && idx[i] === last;
      const cls = "bus" + (isNext ? " next" : isLast ? " last" : " other");
      let b = buses.current.get(v.id);
      if (!b) {
        const h = holder(cls, `<i></i><b>${BUS}</b><span></span>`);
        h.outer.style.cursor = "pointer";
        const marker = new mapboxgl.Marker({ element: h.outer }).setLngLat([v.lon, v.lat]).setPopup(new mapboxgl.Popup({ offset: 18, closeButton: false })).addTo(m);
        b = { marker, inner: h.inner };
        buses.current.set(v.id, b);
      } else b.marker.setLngLat([v.lon, v.lat]);
      if (b.inner.className !== cls) b.inner.className = cls;
      b.marker.getElement().style.zIndex = isNext || isLast ? "2" : "1";
      const tag = b.inner.lastElementChild as HTMLElement;
      const text = isNext ? "próximo a chegar" : isLast ? "último que passou" : "";
      if (tag.textContent !== text) tag.textContent = text;
      (b.inner.firstElementChild as HTMLElement).style.transform = `rotate(${bearing(idx[i]).toFixed(0)}deg)`;
      const where = isNext ? "É o próximo a chegar ao ponto." : isLast ? "Foi o último a passar pelo ponto." : idx[i] > cut ? "Já passou do ponto." : "Ainda vai passar pelo ponto.";
      b.marker.getPopup()?.setText(`Ônibus ${v.id}${v.age != null ? ` · sinal há ${v.age} s` : ""}. ${where}`);
    });
    buses.current.forEach((b, id) => { if (!seen.has(id)) { b.marker.remove(); buses.current.delete(id); } });
  };

  const renderAt = (sec: number) => {
    const m = map.current;
    if (!m || !geo || !cur || !m.getSource("gap")) return;
    const atEnd = !replay || sec >= span - 1;
    drawBuses(m, geo, atEnd ? geo.vehicles : positionsAt(replay, sec));
    if (pinSub.current) {
      const since = cur.gap_seconds - (span - sec);
      pinSub.current.textContent = atEnd || !replay ? `${minutes(cur.gap_seconds)} sem passar` : since > 0 ? `${minutes(Math.round(since))} sem passar` : "antes do intervalo";
    }
  };

  // Estrutura fixa de cada visão: alfinetes da cidade ou o caso selecionado.
  useEffect(() => {
    const m = map.current;
    if (!m || !rev) return;
    pins.current.forEach((k) => k.remove()); pins.current = [];
    buses.current.forEach((b) => b.marker.remove()); buses.current.clear();
    pinSub.current = null;
    const dur = (ms: number) => (calm() ? 0 : ms);
    const wide = (el.current?.clientWidth ?? 0) > 700;
    if (!cur || !geo) {
      for (const id of ["after", "before", "gap", "stops"]) (m.getSource(id) as mapboxgl.GeoJSONSource | undefined)?.setData(EMPTY);
      const b = new mapboxgl.LngLatBounds();
      list.forEach((a) => {
        const g = geos[a.id];
        if (!g) return;
        b.extend([g.stop.lon, g.stop.lat]);
        const { outer, inner } = holder("case-pin", `<b>${a.line.replace(/[<>&]/g, "")}</b>`);
        inner.title = `Linha ${a.line} no ponto ${a.stop_name}: ${minutes(a.gap_seconds)} sem passar`;
        outer.style.cursor = "pointer";
        outer.addEventListener("click", () => { setSel(a.id); setPanel(true); });
        pins.current.push(new mapboxgl.Marker({ element: outer, anchor: "bottom" }).setLngLat([g.stop.lon, g.stop.lat]).addTo(m));
      });
      if (!b.isEmpty()) m.fitBounds(b, { padding: 90, pitch: 0, bearing: 0, duration: dur(2200), maxZoom: 12 });
      return;
    }
    const { outer, inner } = holder("stop-pin");
    const card = document.createElement("div");
    const label = document.createElement("b"); label.textContent = "Ponto " + geo.stop.name;
    const sub = document.createElement("small");
    card.append(label, sub);
    const pin = document.createElement("i");
    pin.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M12 6v8"/><path d="M12 18h.01"/></svg>';
    inner.append(card, pin);
    outer.style.zIndex = "3";
    pinSub.current = sub;
    pins.current.push(new mapboxgl.Marker({ element: outer, anchor: "bottom" }).setLngLat([geo.stop.lon, geo.stop.lat]).addTo(m));
    renderAt(tRef.current || Infinity);
    const b = new mapboxgl.LngLatBounds();
    geo.shape.forEach(([la, lo]) => b.extend([lo, la]));
    m.fitBounds(b, { padding: { top: 70, bottom: 110, left: 50, right: wide && panel ? 300 : 50 }, pitch: 30, bearing: 0, duration: dur(1600) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, geos, alerts, rev]);

  // Redesenha quando o replay chega ou o usuário arrasta o relógio.
  useEffect(() => { if (!playing) renderAt(t); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [t, replay, rev]);

  // Animação: avança o relógio e move os ônibus a cada quadro.
  useEffect(() => {
    if (!playing || !replay) return;
    let raf = 0, last = performance.now(), shown = 0;
    const tick = (now: number) => {
      tRef.current = Math.min(span, tRef.current + ((now - last) / 1000) * speed);
      last = now;
      renderAt(tRef.current);
      if (now - shown > 200) { shown = now; setT(tRef.current); }
      if (tRef.current >= span) { setT(span); setPlaying(false); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, speed, replay]);

  const toggle = () => {
    if (!replay) return;
    if (!playing && tRef.current >= span - 1) { tRef.current = 0; setT(0); }
    setPlaying((p) => !p);
  };

  const flyToStop = () => {
    const m = map.current;
    if (!m || !geo) return;
    let k = 0, best = Infinity;
    geo.shape.forEach(([a, c], i) => { const d = (a - geo.stop.lat) ** 2 + (c - geo.stop.lon) ** 2; if (d < best) { best = d; k = i; } });
    const [a1, o1] = geo.shape[Math.max(0, k - 3)], [a2, o2] = geo.shape[Math.min(geo.shape.length - 1, k + 3)];
    const bearing = (Math.atan2((o2 - o1) * Math.cos((a1 * Math.PI) / 180), a2 - a1) * 180) / Math.PI;
    if (calm()) { m.jumpTo({ center: [geo.stop.lon, geo.stop.lat], zoom: 16.2, pitch: 60, bearing }); return; }
    m.flyTo({ center: [geo.stop.lon, geo.stop.lat], zoom: 16.2, pitch: 62, bearing, duration: 3600, essential: true });
    m.once("moveend", () => m.easeTo({ bearing: bearing + 35, duration: 9000, easing: (x) => x }));
  };

  const fitLine = () => {
    const m = map.current;
    if (!m || !geo) return;
    const b = new mapboxgl.LngLatBounds();
    geo.shape.forEach(([la, lo]) => b.extend([lo, la]));
    m.fitBounds(b, { padding: { top: 70, bottom: 110, left: 50, right: panel ? 300 : 50 }, pitch: 30, bearing: 0, duration: calm() ? 0 : 1600 });
  };

  const pending = list.filter((a) => a.status === "pending").length;
  // horário da última passagem: instante do caso menos o tempo sem passar
  const lastPass = cur ? (() => {
    const [h, mi, se = 0] = cur.replay_time.split(":").map(Number);
    const x = ((h * 3600 + mi * 60 + se - cur.gap_seconds) % 86400 + 86400) % 86400;
    return [Math.floor(x / 3600), Math.floor((x % 3600) / 60), x % 60].map((n) => String(n).padStart(2, "0")).join(":");
  })() : "";
  return (
    <Shell title="Mapa" pending={pending}>
      <div className="track">
        <section className="track-list" aria-label="Casos">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "6px 2px 2px" }}>
            <h1 style={{ margin: 0 }}>Casos no mapa</h1>
            <Link className="btn" to="/mapa/frota">Frota ao vivo</Link>
            {sel ? <button className="btn" onClick={() => setSel(null)}>Ver todos</button> : null}
          </div>
          {error ? <p className="empty">Não foi possível carregar. {error}</p> : null}
          {!alerts ? [0, 1, 2, 3].map((i) => <div key={i} className="tcard skel" style={{ height: 118 }} aria-hidden="true" />) : null}
          {list.map((a) => {
            const st = statusOf(a), ratio = Math.min(1, a.median_seconds / a.gap_seconds + 0.25);
            return (
              <button key={a.id} className={"tcard" + (a.id === sel ? " on" : "")} onClick={() => { setSel(a.id); setPanel(true); }} aria-pressed={a.id === sel}>
                <span className="tcard-head"><span className="badge">{a.line}</span><span className={"pill-s " + st.tone}><i />{st.label}</span></span>
                <span className="tline"><i className="a" /><span className="bar"><span style={{ width: `${ratio * 100}%` }} /></span><Icon name="bus" size={13} /><span className="bar rest" /><i /></span>
                <span className="tcard-ends"><span>{a.stop_name}</span><span>{a.direction}</span></span>
                <span className="tcard-foot">{minutes(a.gap_seconds)} sem passar · normal {minutes(a.median_seconds)}</span>
              </button>
            );
          })}
        </section>
        <section className="track-map" aria-label="Mapa">
          <div ref={el} className="leaf" />
          {!token ? <p className="map-msg">Defina VITE_MAPBOX_TOKEN para carregar o mapa.</p> : !rev ? <div className="map-load skel" role="status" aria-label="Carregando o mapa" /> : null}
          <div className="legend">
            {cur ? (
              <><span><i className="lg-bus" />Próximo a chegar</span><span><i className="lg-bus last" />Último que passou</span><span><i className="lg-bus other" />Outros ônibus</span><span><i className="lg-gap" />Trecho sem ônibus</span><span><i className="lg-dot on" />Ponto esperando</span></>
            ) : (
              <span><i className="lg-stop" />Cada alfinete é um caso aberto. Clique para ver a linha.</span>
            )}
          </div>
          {cur && geo ? (
            <div className="cam">
              <button className="btn" onClick={flyToStop}><Icon name="camera" size={12} /> Voar até o ponto</button>
              <button className="btn" onClick={fitLine}><Icon name="route" size={12} /> Linha inteira</button>
              {replay ? <button className="btn" onClick={() => setShowReplay((v) => !v)} aria-expanded={showReplay} aria-label="Rever os 20 minutos antes do caso" title="Rever os 20 minutos antes do caso"><Icon name="play" size={12} /></button> : null}
            </div>
          ) : null}
          {cur && replay && showReplay ? (
            <div className="replay">
              <button className="replay-play" onClick={toggle} aria-label={playing ? "Pausar o replay" : "Reproduzir os 20 minutos antes do caso"}><Icon name={playing ? "pause" : "play"} size={13} /></button>
              <span className="replay-clock">{clock(replay.start + t)}</span>
              <label className="sr" htmlFor="replay-range">Instante do replay</label>
              <input id="replay-range" type="range" min={0} max={span} step={5} value={Math.round(t)} onChange={(e) => { setPlaying(false); tRef.current = Number(e.target.value); setT(tRef.current); }} />
              <span className="replay-end">{clock(replay.end)}</span>
              <div className="replay-speed" role="group" aria-label="Velocidade">
                {SPEEDS.map((s) => <button key={s} className={s === speed ? "on" : ""} onClick={() => setSpeed(s)} aria-pressed={s === speed}>{s}×</button>)}
              </div>
              <button className="icon-btn" style={{ border: 0, background: "transparent" }} aria-label="Fechar o replay" onClick={() => { setPlaying(false); tRef.current = span; setT(span); setShowReplay(false); }}>✕</button>
            </div>
          ) : null}
          {cur && panel ? (
            <aside className="float">
              <div className="float-card">
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <span className="badge">{cur.line}</span>
                  <div><strong style={{ fontWeight: 500 }}>{cur.stop_name}</strong><div style={{ color: "var(--muted)", fontSize: 12 }}>Sentido {cur.direction}</div></div>
                </div>
                <ol className="story">
                  <li className="gone"><b>Último ônibus passou às {lastPass}</b><span>Há {minutes(cur.gap_seconds)}. {info.hasLast ? "No mapa: cinza, já adiante do ponto." : "Ele já saiu deste trecho do mapa."}</span></li>
                  <li className="wait"><b>{affected} {affected === 1 ? "ponto esperando" : "pontos esperando"}</b><span>O trecho laranja está sem nenhum ônibus. O normal aqui é um a cada {minutes(cur.median_seconds)}.</span></li>
                  <li className="come"><b>{info.nextKm >= 0 ? `Próximo ônibus a ${String(info.nextKm).replace(".", ",")} km` : "Nenhum ônibus a caminho"}</b><span>{info.nextKm >= 0 ? "No mapa: azul, pulsando. É ele que fecha o intervalo." : "Não há ônibus da linha com sinal antes do ponto."}</span></li>
                </ol>
                <div style={{ color: "var(--faint)", fontSize: 11.5 }}>{geo ? `${geo.vehicles.length} ônibus da linha com sinal no total` : "Carregando…"}</div>
              </div>
              <div className="float-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong style={{ fontWeight: 500 }}>Atividade</strong>
                  <button className="icon-btn" aria-label="Fechar painel" onClick={() => setPanel(false)} style={{ border: 0 }}>✕</button>
                </div>
                <ol className="tl">
                  {STEPS.map((s, i) => {
                    const done = i < stepsDone(cur);
                    const text = i === 0 ? `Detectou o intervalo às ${cur.replay_time.slice(0, 5)}` : i === 3 ? (cur.status === "pending" ? "Aguardando a sua decisão" : cur.status === "approved" ? "Aprovou o aviso" : "Rejeitou o aviso") : done ? "Concluiu a etapa" : "Ainda não começou";
                    return <li key={s} className={done ? "on" : ""}><b>{s}</b><span>{text}</span></li>;
                  })}
                </ol>
                <Link to={`/caso/${cur.id}`} className="btn primary" style={{ display: "inline-flex", alignItems: "center", alignSelf: "flex-start" }}>Abrir caso</Link>
              </div>
            </aside>
          ) : null}
        </section>
      </div>
    </Shell>
  );
}

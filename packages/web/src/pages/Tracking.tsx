import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { alertGeo, listAlerts } from "../api/client";
import type { Alert, Geo } from "../api/types";
import { Icon } from "../components/Icon";
import { Shell } from "../components/Shell";
import { statusOf, stepsDone, STEPS } from "../state";
import { minutes } from "../format";

const BUS = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z"/><path d="M5 11h14"/><path d="M8 20l1-3"/><path d="M16 20l-1-3"/></svg>';
const EMPTY = { type: "FeatureCollection" as const, features: [] };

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

export function Tracking() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [geos, setGeos] = useState<Record<string, Geo>>({});
  const [sel, setSel] = useState<string | null>(null);
  const [panel, setPanel] = useState(true);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const markers = useRef<mapboxgl.Marker[]>([]);
  const token = import.meta.env.VITE_MAPBOX_TOKEN as string | undefined;

  useEffect(() => {
    listAlerts()
      .then(async (all) => {
        const sorted = [...all].sort((a, b) => b.gap_seconds / b.median_seconds - a.gap_seconds / a.median_seconds);
        setAlerts(sorted);
        const pairs = await Promise.all(sorted.map(async (a) => [a.id, await alertGeo(a.id)] as const));
        setGeos(Object.fromEntries(pairs.filter(([, g]) => g)) as Record<string, Geo>);
      })
      .catch((e) => setError(String(e.message ?? e)));
  }, []);

  useEffect(() => {
    if (!el.current || map.current || !token) return;
    mapboxgl.accessToken = token;
    const m = new mapboxgl.Map({ container: el.current, style: "mapbox://styles/mapbox/light-v11", center: [-43.35, -22.9], zoom: 10, attributionControl: false });
    m.addControl(new mapboxgl.AttributionControl({ compact: true }), "bottom-left");
    m.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "bottom-right");
    m.on("load", () => {
      for (const id of ["after", "before", "gap", "stops"]) m.addSource(id, { type: "geojson", data: EMPTY });
      const round = { "line-cap": "round" as const, "line-join": "round" as const };
      m.addLayer({ id: "after-casing", type: "line", source: "after", layout: round, paint: { "line-color": "#ffffff", "line-width": 8 } });
      m.addLayer({ id: "before-casing", type: "line", source: "before", layout: round, paint: { "line-color": "#ffffff", "line-width": 9 } });
      m.addLayer({ id: "after", type: "line", source: "after", layout: round, paint: { "line-color": "#a9c0ee", "line-width": 4 } });
      m.addLayer({ id: "before", type: "line", source: "before", layout: round, paint: { "line-color": "#1d4ed8", "line-width": 5 } });
      m.addLayer({ id: "gap-glow", type: "line", source: "gap", layout: round, paint: { "line-color": "#e8672c", "line-width": 16, "line-opacity": 0.16 } });
      m.addLayer({ id: "gap", type: "line", source: "gap", layout: round, paint: { "line-color": "#e8672c", "line-width": 5, "line-dasharray": [0.4, 1.8] } });
      m.addLayer({
        id: "stops", type: "circle", source: "stops", minzoom: 11.5,
        paint: {
          "circle-radius": ["case", ["get", "affected"], 5, 3.5],
          "circle-color": ["case", ["get", "affected"], "#e8672c", "#ffffff"],
          "circle-stroke-width": ["case", ["get", "affected"], 2, 1.5],
          "circle-stroke-color": ["case", ["get", "affected"], "#ffffff", "#7a7a80"],
        },
      });
      m.on("click", "stops", (e) => {
        const f = e.features?.[0];
        if (!f) return;
        const p = (f as unknown as { properties: { name: string; affected: boolean } }).properties;
        new mapboxgl.Popup({ offset: 10, closeButton: false }).setLngLat(e.lngLat).setText(p.affected ? `${p.name} · dentro do trecho sem ônibus` : p.name).addTo(m);
      });
      m.on("mouseenter", "stops", () => (m.getCanvas().style.cursor = "pointer"));
      m.on("mouseleave", "stops", () => (m.getCanvas().style.cursor = ""));
      setReady(true);
    });
    map.current = m;
    return () => { m.remove(); map.current = null; setReady(false); };
  }, [token]);

  const cur = alerts.find((a) => a.id === sel) ?? null;
  const geo = sel ? geos[sel] ?? null : null;

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    markers.current.forEach((k) => k.remove());
    markers.current = [];
    const src = (id: string) => m.getSource(id) as mapboxgl.GeoJSONSource | undefined;
    const line = (id: string, pts: [number, number][]) =>
      src(id)?.setData(pts.length > 1 ? { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: pts.map(([la, lo]) => [lo, la]) } } : EMPTY);
    const wide = (el.current?.clientWidth ?? 0) > 700;

    // Visão da cidade: um alfinete por caso.
    if (!cur || !geo) {
      line("after", []); line("before", []); line("gap", []); src("stops")?.setData(EMPTY);
      const b = new mapboxgl.LngLatBounds();
      alerts.forEach((a) => {
        const g = geos[a.id];
        if (!g) return;
        b.extend([g.stop.lon, g.stop.lat]);
        const { outer, inner } = holder("case-pin", `<b>${a.line.replace(/[<>&]/g, "")}</b>`);
        inner.title = `Linha ${a.line} no ponto ${a.stop_name}: ${minutes(a.gap_seconds)} sem passar`;
        outer.style.cursor = "pointer";
        outer.addEventListener("click", () => { setSel(a.id); setPanel(true); });
        markers.current.push(new mapboxgl.Marker({ element: outer, anchor: "bottom" }).setLngLat([g.stop.lon, g.stop.lat]).addTo(m));
      });
      if (!b.isEmpty()) m.fitBounds(b, { padding: 90, pitch: 0, duration: 1200, maxZoom: 12 });
      return;
    }

    // Caso selecionado: traçado, trecho sem ônibus, pontos e ônibus.
    const nearest = (la: number, lo: number) => { let k = 0, best = Infinity; geo.shape.forEach(([a, c], i) => { const d = (a - la) ** 2 + (c - lo) ** 2; if (d < best) { best = d; k = i; } }); return k; };
    const cut = nearest(geo.stop.lat, geo.stop.lon);
    const idx = geo.vehicles.map((v) => nearest(v.lat, v.lon));
    const coming = idx.filter((i) => i < cut);
    const next = coming.length ? Math.max(...coming) : 0;
    line("after", geo.shape.slice(cut));
    line("before", geo.shape.slice(0, next + 1));
    line("gap", geo.shape.slice(next, cut + 1));
    src("stops")?.setData({
      type: "FeatureCollection",
      features: (geo.stops ?? []).map((s) => {
        const k = nearest(s.lat, s.lon);
        return { type: "Feature" as const, properties: { name: s.name, affected: k > next && k <= cut }, geometry: { type: "Point" as const, coordinates: [s.lon, s.lat] } };
      }),
    });
    const bearing = (k: number) => {
      const [a1, o1] = geo.shape[Math.min(k, geo.shape.length - 2)], [a2, o2] = geo.shape[Math.min(k + 1, geo.shape.length - 1)];
      return (Math.atan2((o2 - o1) * Math.cos((a1 * Math.PI) / 180), a2 - a1) * 180) / Math.PI;
    };
    geo.vehicles.forEach((v, i) => {
      const isNext = idx[i] === next && coming.length > 0;
      const { outer } = holder("bus" + (isNext ? " next" : idx[i] > cut ? " past" : ""), `<i style="transform: rotate(${bearing(idx[i]).toFixed(0)}deg)"></i><b>${BUS}</b>` + (isNext ? "<span>próximo a chegar</span>" : ""));
      outer.style.cursor = "pointer";
      if (isNext) outer.style.zIndex = "2";
      const where = isNext ? "É o próximo a chegar ao ponto." : idx[i] > cut ? "Já passou do ponto." : "Ainda vai passar pelo ponto.";
      markers.current.push(
        new mapboxgl.Marker({ element: outer }).setLngLat([v.lon, v.lat])
          .setPopup(new mapboxgl.Popup({ offset: 18, closeButton: false }).setText(`Ônibus ${v.id} · sinal há ${v.age} s. ${where}`)).addTo(m),
      );
    });
    const { outer, inner } = holder("stop-pin");
    const card = document.createElement("div");
    const label = document.createElement("b"); label.textContent = "Ponto " + geo.stop.name;
    const sub = document.createElement("small"); sub.textContent = `${minutes(cur.gap_seconds)} sem passar`;
    card.append(label, sub);
    const pin = document.createElement("i");
    pin.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M12 6v8"/><path d="M12 18h.01"/></svg>';
    inner.append(card, pin);
    outer.style.zIndex = "3";
    markers.current.push(new mapboxgl.Marker({ element: outer, anchor: "bottom" }).setLngLat([geo.stop.lon, geo.stop.lat]).addTo(m));
    const b = new mapboxgl.LngLatBounds();
    geo.shape.forEach(([la, lo]) => b.extend([lo, la]));
    m.fitBounds(b, { padding: { top: 70, bottom: 60, left: 50, right: wide && panel ? 300 : 50 }, pitch: 30, duration: 1400 });
  }, [sel, geos, alerts, ready]);

  const pending = alerts.filter((a) => a.status === "pending").length;
  const affected = geo && cur ? (() => {
    const near = (la: number, lo: number) => { let k = 0, best = Infinity; geo.shape.forEach(([a, c], i) => { const d = (a - la) ** 2 + (c - lo) ** 2; if (d < best) { best = d; k = i; } }); return k; };
    const cut = near(geo.stop.lat, geo.stop.lon);
    const coming = geo.vehicles.map((v) => near(v.lat, v.lon)).filter((i) => i < cut);
    const next = coming.length ? Math.max(...coming) : 0;
    return (geo.stops ?? []).filter((s) => { const k = near(s.lat, s.lon); return k > next && k <= cut; }).length;
  })() : 0;

  return (
    <Shell title="Mapa" pending={pending}>
      <div className="track">
        <section className="track-list" aria-label="Casos">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "6px 2px 2px" }}>
            <h1 style={{ margin: 0 }}>Casos no mapa</h1>
            {sel ? <button className="btn" onClick={() => setSel(null)}>Ver todos</button> : null}
          </div>
          {error ? <p className="empty">Não foi possível carregar. {error}</p> : null}
          {alerts.map((a) => {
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
          {!token ? <p className="map-msg">Defina VITE_MAPBOX_TOKEN para carregar o mapa.</p> : null}
          <div className="legend">
            {cur ? (
              <><span><i className="lg-bus" />Ônibus (seta = sentido)</span><span><i className="lg-gap" />Trecho sem ônibus</span><span><i className="lg-dot on" />Ponto no trecho</span><span><i className="lg-dot" />Outros pontos</span></>
            ) : (
              <span><i className="lg-stop" />Cada alfinete é um caso aberto. Clique para ver a linha.</span>
            )}
          </div>
          {cur && panel ? (
            <aside className="float">
              <div className="float-card">
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <span className="badge">{cur.line}</span>
                  <div><strong style={{ fontWeight: 500 }}>{cur.stop_name}</strong><div style={{ color: "var(--muted)", fontSize: 12 }}>Sentido {cur.direction}</div></div>
                </div>
                <div className="float-row"><Icon name="warn" size={12} />{minutes(cur.gap_seconds)} sem passar</div>
                <div className="float-row"><Icon name="pin" size={12} />{geo ? `${affected} pontos no trecho sem ônibus` : "Carregando…"}</div>
                <div className="float-row"><Icon name="bus" size={12} />{geo ? `${geo.vehicles.length} ônibus da linha com sinal` : "Carregando…"}</div>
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

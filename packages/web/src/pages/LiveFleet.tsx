import mapboxgl from "mapbox-gl";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { liveFleet, type FleetSnapshot } from "../api/client";
import { Shell } from "../components/Shell";

const localTime = (value: string) => new Date(value).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });

export function LiveFleet() {
  const [params] = useSearchParams();
  const line = params.get("linha")?.trim() || "371";
  return <FleetLine key={line} line={line} />;
}

function FleetLine({ line }: { line: string }) {
  const [, setParams] = useSearchParams();
  const [input, setInput] = useState(line);
  const [snapshot, setSnapshot] = useState<FleetSnapshot | null>(null);
  const [error, setError] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const fitted = useRef(false);

  useEffect(() => {
    if (!container.current || !mapboxgl.supported()) return;
    const instance = new mapboxgl.Map({
      container: container.current, center: [-43.35, -22.9], zoom: 10,
      style: { version: 8, sources: { osm: { type: "raster", tileSize: 256,
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        attribution: "© OpenStreetMap contributors" } },
        layers: [{ id: "osm", type: "raster", source: "osm" }] },
    });
    map.current = instance;
    return () => { map.current = null; instance.remove(); };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    fitted.current = false;
    async function poll() {
      let delay = 60000;
      try {
        const next = await liveFleet(line, controller.signal);
        if (next.state === "updating") delay = 5000;
        if (!controller.signal.aborted) { setSnapshot(next); setError(false); }
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
      if (!controller.signal.aborted) timer = setTimeout(poll, delay);
    }
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [line]);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !snapshot) return;
    const latest = new Map<string, FleetSnapshot["observations"][number]>();
    for (const observation of snapshot.observations) {
      if (!observation.id_veiculo || !Number.isFinite(observation.latitude) || !Number.isFinite(observation.longitude)
          || Math.abs(observation.latitude) > 90 || Math.abs(observation.longitude) > 180
          || !Number.isFinite(Date.parse(observation.datetime))) continue;
      const previous = latest.get(observation.id_veiculo);
      if (!previous || Date.parse(observation.datetime) > Date.parse(previous.datetime)) {
        latest.set(observation.id_veiculo, observation);
      }
    }
    const bounds = new mapboxgl.LngLatBounds();
    const markers = Array.from(latest.values(), (vehicle) => {
      const point: [number, number] = [vehicle.longitude, vehicle.latitude];
      bounds.extend(point);
      return new mapboxgl.Marker().setLngLat(point)
        .setPopup(new mapboxgl.Popup().setText(`${vehicle.id_veiculo} · GPS às ${localTime(vehicle.datetime)}`))
        .addTo(instance);
    });
    if (!bounds.isEmpty() && !fitted.current) {
      instance.fitBounds(bounds, { padding: 50, maxZoom: 14, duration: 0 });
      fitted.current = true;
    }
    return () => { markers.forEach((marker) => marker.remove()); };
  }, [snapshot]);

  return <Shell title="Frota ao vivo">
    <div className="track">
      <section className="track-list">
        <h1>Frota ao vivo</h1>
        <Link to="/mapa">Voltar aos casos</Link>
        <form onSubmit={(event) => {
          event.preventDefault();
          if (input.trim()) setParams({ linha: input.trim() });
        }}>
          <label>Linha <input value={input} onChange={(event) => setInput(event.target.value)} maxLength={32} required /></label>
          <button className="btn" type="submit">Consultar</button>
        </form>
        <div role="status">
          {error && <p>Fonte indisponível. Nova tentativa em um minuto.</p>}
          {snapshot?.line === line ? <>
            {snapshot.state === "updating" && !error && <p>Atualizando as posições da linha {line}…</p>}
            {snapshot.state === "source_unavailable" && !error && <p>Fonte indisponível.</p>}
            {snapshot.received_minute_utc && <>
              <p>{snapshot.from_cache || error ? "Última leitura disponível" : "Leitura da SMTR"} · {localTime(snapshot.received_minute_utc)}</p>
              {snapshot.latest_fix_at && <p>Última posição GPS às {localTime(snapshot.latest_fix_at)}.</p>}
              {snapshot.freshness === "stale" && <p>Posições desatualizadas.</p>}
              {snapshot.partial && <p>Cobertura parcial neste minuto.</p>}
              {!snapshot.observations.length && <p>Nenhuma posição recebida nesta leitura.</p>}
            </>}
          </> : !error && <p>Consultando a linha {line}…</p>}
        </div>
      </section>
      {!mapboxgl.supported() && <p>Mapa indisponível neste navegador.</p>}
      <div ref={container} aria-label={`Posições da linha ${line}`} style={{ minHeight: 400, width: "100%" }} />
    </div>
  </Shell>;
}

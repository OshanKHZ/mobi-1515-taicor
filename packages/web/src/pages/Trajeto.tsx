import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import logo from "../assets/urca-logo-azul.svg";
import { Icon } from "../components/Icon";
import { MODO_LABEL } from "../modo";
import { registrar } from "../pedidos";
import { STOPS } from "../qr";
import { fc, mpp, shelter, vehicle } from "../components/BusQueue";
import { agruparDestino, buscarPontos, carregarRede, planejar, pontosPerto, type Perna, type Ponto, type Trajeto as T } from "../trajeto";

// Trajeto para quem ainda não está no ponto: de onde sai e para onde vai,
// com o mapa mostrando a caminhada até o ponto certo, o ônibus e a troca.
const token = import.meta.env.VITE_MAPBOX_TOKEN as string | undefined;
const metros = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`);
const minutosAPe = (m: number) => Math.max(1, Math.round(m / 75)); // ~4,5 km/h
type Rede = Awaited<ReturnType<typeof carregarRede>>;

function marcador(html: string, cls: string) {
  const holder = document.createElement("div");
  const el = document.createElement("div");
  el.className = cls;
  el.innerHTML = html;
  holder.appendChild(el);
  return holder;
}

const rumo = (a: [number, number], b: [number, number]) => {
  const r = Math.PI / 180, y = Math.sin((b[1] - a[1]) * r) * Math.cos(b[0] * r);
  const x = Math.cos(a[0] * r) * Math.sin(b[0] * r) - Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos((b[1] - a[1]) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
};
const dm = (a: [number, number], b: [number, number]) => Math.hypot((a[0] - b[0]) * 111320, (a[1] - b[1]) * 111320 * Math.cos((a[0] * Math.PI) / 180));

// Percurso em trechos: a pé até o ponto e cada perna de ônibus (lat, lon).
interface Trecho { tipo: "ape" | "bus"; line?: string; modo?: Perna["modo"]; pts: [number, number][]; cum: number[] }
function trechos(t: T, eu: { lat: number; lon: number } | null): Trecho[] {
  const mk = (tipo: Trecho["tipo"], pts: [number, number][], p?: Perna): Trecho => {
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dm(pts[i - 1], pts[i]));
    return { tipo, pts, cum, line: p?.line, modo: p?.modo };
  };
  const out: Trecho[] = [];
  if (eu) out.push(mk("ape", [[eu.lat, eu.lon], [t.pernas[0].embarque.lat, t.pernas[0].embarque.lon]]));
  t.pernas.forEach((p) => out.push(mk("bus", p.caminho.map((x) => [x.lat, x.lon] as [number, number]), p)));
  return out;
}
function pontoEm(tr: Trecho, f: number): { pos: [number, number]; hd: number } {
  const total = tr.cum[tr.cum.length - 1] || 1, alvo = f * total;
  let i = 1; while (i < tr.cum.length - 1 && tr.cum[i] < alvo) i++;
  const a = tr.pts[i - 1], b = tr.pts[i], seg = tr.cum[i] - tr.cum[i - 1] || 1, k = Math.min(1, Math.max(0, (alvo - tr.cum[i - 1]) / seg));
  return { pos: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], hd: rumo(a, b) };
}

// Maquete inclinada como a da página do ponto: abrigos 3D nos pontos de embarque
// e descida, o ônibus 3D andando pela rota e a câmera acompanhando o percurso.
function Mapa({ t, eu }: { t: T; eu: { lat: number; lon: number } | null }) {
  const el = useRef<HTMLDivElement>(null);
  const [fase, setFase] = useState(0); // índice do trecho em andamento
  const [rodada, setRodada] = useState(0);
  useEffect(() => {
    if (!el.current || !token) return;
    mapboxgl.accessToken = token;
    const tr = trechos(t, eu);
    const p0 = tr[0].pts[0], p1 = tr[0].pts[Math.min(1, tr[0].pts.length - 1)];
    const m = new mapboxgl.Map({ container: el.current, style: "mapbox://styles/mapbox/standard", interactive: false, attributionControl: false,
      center: [p0[1], p0[0]], zoom: tr[0].tipo === "ape" ? 16.6 : 15, pitch: 62, bearing: rumo(p0, p1),
      config: { basemap: { showPointOfInterestLabels: false, showTransitLabels: false } } });
    let raf = 0, vivo = true;
    m.on("style.load", () => {
      const linha = (id: string, pts: [number, number][], paint: Record<string, unknown>) => {
        m.addSource(id, { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: pts.map(([a, o]) => [o, a]) } } });
        m.addLayer({ id, type: "line", slot: "middle", source: id, layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-emissive-strength": 1, ...paint } } as mapboxgl.LayerSpecification);
      };
      tr.forEach((x, k) => {
        if (x.tipo === "ape") linha(`t${k}`, x.pts, { "line-color": "#334155", "line-width": 5, "line-dasharray": [0.3, 1.4] });
        else { linha(`t${k}c`, x.pts, { "line-color": "#ffffff", "line-width": 10 }); linha(`t${k}`, x.pts, { "line-color": k > (eu ? 1 : 0) ? "#7c6cf0" : "#0e7aff", "line-width": 6 }); }
      });
      m.addSource("modelos", { type: "geojson", data: fc([]) });
      m.addLayer({ id: "modelos", type: "fill-extrusion", source: "modelos", paint: { "fill-extrusion-color": ["get", "color"], "fill-extrusion-base": ["get", "base"], "fill-extrusion-height": ["get", "top"], "fill-extrusion-emissive-strength": 0.7 } });
      // abrigos fixos em cada embarque e na descida final
      const abrigos = (u: number) => [...t.pernas.map((p) => ({ c: [p.embarque.lat, p.embarque.lon] as [number, number], hd: rumo([p.caminho[0].lat, p.caminho[0].lon], [p.caminho[1]?.lat ?? p.caminho[0].lat, p.caminho[1]?.lon ?? p.caminho[0].lon]) })),
        { c: [t.pernas[t.pernas.length - 1].descida.lat, t.pernas[t.pernas.length - 1].descida.lon] as [number, number], hd: 0 }].flatMap((a) => shelter(a.c, a.hd, u));
      const pessoa = document.createElement("div"); pessoa.className = "tm-eu"; pessoa.innerHTML = "<i></i><span>Você</span>";
      const mkPessoa = new mapboxgl.Marker({ element: pessoa, anchor: "bottom" }).setLngLat([p0[1], p0[0]]).addTo(m);
      const dur = tr.map((x) => (x.tipo === "ape" ? 5000 : Math.min(14000, Math.max(6000, x.cum[x.cum.length - 1] * 1.2))));
      let k = 0, t0 = performance.now();
      setFase(0);
      const passo = (agora: number) => {
        if (!vivo) return;
        const x = tr[k], f = Math.min(1, (agora - t0) / dur[k]);
        const { pos, hd } = pontoEm(x, f);
        const u = mpp(m);
        const busParts = x.tipo === "bus" ? vehicle(pos, hd, u * 1.4, true, x.modo ?? "onibus") : [];
        (m.getSource("modelos") as mapboxgl.GeoJSONSource | undefined)?.setData(fc([...abrigos(u), ...busParts]));
        if (x.tipo === "ape") mkPessoa.setLngLat([pos[1], pos[0]]);
        m.jumpTo({ center: [pos[1], pos[0]], bearing: m.getBearing() + (((hd - m.getBearing() + 540) % 360) - 180) * 0.05, zoom: x.tipo === "ape" ? 16.6 : 15.2 });
        if (f >= 1) {
          if (k + 1 < tr.length) { k++; t0 = agora; setFase(k); if (tr[k].tipo === "bus") mkPessoa.remove(); }
          else { setFase(tr.length); return; }
        }
        raf = requestAnimationFrame(passo);
      };
      raf = requestAnimationFrame(passo);
    });
    t.pernas.forEach((p, k) => new mapboxgl.Marker({ element: marcador(`<b>${p.line}</b><span>${k ? "Troque aqui" : "Embarque aqui"}</span>`, "tm-ponto" + (k ? " troca" : "")), anchor: "bottom", offset: [0, -30] }).setLngLat([p.embarque.lon, p.embarque.lat]).addTo(m));
    const fim = t.pernas[t.pernas.length - 1].descida;
    new mapboxgl.Marker({ element: marcador(`<span>Desça: ${fim.name}</span>`, "tm-fim"), anchor: "bottom", offset: [0, -30] }).setLngLat([fim.lon, fim.lat]).addTo(m);
    return () => { vivo = false; cancelAnimationFrame(raf); m.remove(); };
  }, [t, eu, rodada]);
  if (!token) return null;
  const tr = trechos(t, eu);
  return (
    <div className="dio tm-dio">
      <div className="dio-base" />
      <div className="dio-map" ref={el} />
      <i className="dio-cloud c1" /><i className="dio-cloud c2" />
      <div className="tm-etapas">
        {tr.map((x, k) => <span key={k} className={fase === k ? "on" : fase > k ? "ok" : ""}><b>{k + 1}</b>{x.tipo === "ape" ? "Até o ponto" : k > (eu ? 1 : 0) ? `Troca: ${x.line}` : `No ${x.line}`}</span>)}
      </div>
      {fase >= tr.length ? <button className="tm-denovo" onClick={() => setRodada((n) => n + 1)}><Icon name="play" size={12} />Ver o trajeto de novo</button> : null}
    </div>
  );
}

export function Trajeto() {
  const [r, setR] = useState<Rede | null>(null);
  const [origem, setOrigem] = useState("");
  const [destino, setDestino] = useState("");
  const [eu, setEu] = useState<{ lat: number; lon: number } | null>(null);
  const [geo, setGeo] = useState("");
  const [busca, setBusca] = useState<{ o: string; d: string; eu: { lat: number; lon: number } | null } | null>(null);
  const [sel, setSel] = useState(0);
  useEffect(() => { carregarRede().then(setR).catch(() => setGeo("Não foi possível carregar as linhas.")); }, []);
  const nomes = useMemo(() => (r ? [...new Set(r.P.map((p) => p.name))].sort((a, b) => a.localeCompare(b, "pt-BR")) : []), [r]);

  const usarLocal = () => {
    if (!navigator.geolocation) return setGeo("Este navegador não informa a localização.");
    setGeo("Procurando sua localização…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setEu({ lat: p.coords.latitude, lon: p.coords.longitude }); setOrigem(""); setGeo(""); },
      () => setGeo("Não foi possível usar sua localização. Digite de onde você sai."),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const resultado = useMemo<{ lista: T[]; motivo?: string } | null>(() => {
    if (!busca || !r) return null;
    const destinos = agruparDestino(buscarPontos(r, busca.d, 200));
    if (!destinos.length) return { lista: [], motivo: `Não achamos um ponto com "${busca.d}". Tente o nome do bairro, de uma rua ou de um ponto conhecido.` };
    let origens: { p: Ponto; m: number }[];
    if (busca.eu) {
      origens = pontosPerto(r, busca.eu.lat, busca.eu.lon);
      if (!origens.length) return { lista: [], motivo: "Não há ponto de ônibus a até 900 m de você." };
    } else {
      origens = buscarPontos(r, busca.o, 30).map((p) => ({ p, m: 0 }));
      if (!origens.length) return { lista: [], motivo: `Não achamos um ponto com "${busca.o}".` };
    }
    const lista = planejar(r, origens, destinos);
    return lista.length ? { lista } : { lista, motivo: "Nenhuma linha direta ou com uma troca liga esses lugares." };
  }, [busca, r]);
  const atual = resultado?.lista[sel];
  const pode = !!r && destino.trim().length > 1 && (origem.trim().length > 1 || !!eu);

  return (
    <div className="stop-page traj">
      <Link to="/"><img src={logo} alt="Urca" style={{ height: 22, width: "auto" }} /></Link>
      <div><h1>Para onde você vai?</h1><p style={{ color: "var(--muted)", marginTop: 6 }}>Diga de onde sai e para onde vai. A Urca mostra até qual ponto andar e qual ônibus pegar.</p></div>
      <datalist id="paradas">{nomes.map((n) => <option key={n} value={n} />)}</datalist>
      <form className="traj-form" onSubmit={(e) => { e.preventDefault(); if (!pode) return; setSel(0); setBusca({ o: origem.trim(), d: destino.trim(), eu }); registrar({ stopId: "trajeto", stopName: eu ? "Minha localização" : origem.trim(), kind: "destino", text: destino.trim(), served: true }); }}>
        <div className="traj-campos">
          <span className="traj-linha" aria-hidden="true"><i /><b /><i className="fim" /></span>
          <div className="traj-inputs">
            {eu ? (
              <div className="traj-local"><Icon name="pin" size={14} />Sua localização<button type="button" onClick={() => setEu(null)} aria-label="Digitar o ponto de saída">×</button></div>
            ) : (
              <input list="paradas" value={origem} onChange={(e) => setOrigem(e.target.value)} placeholder="De onde você sai? (ponto, rua ou bairro)" aria-label="Origem" />
            )}
            <input list="paradas" value={destino} onChange={(e) => setDestino(e.target.value)} placeholder="Para onde você vai? Ex.: Recreio" aria-label="Destino" />
          </div>
        </div>
        {!eu ? <button type="button" className="traj-gps" onClick={usarLocal}><Icon name="pin" size={13} />Usar minha localização</button> : null}
        {geo ? <small className="traj-geo">{geo}</small> : null}
        <button className="lg-entrar" disabled={!pode} style={{ marginTop: 4 }}>{r ? "Ver trajeto" : "Carregando linhas…"}</button>
      </form>

      {resultado ? (
        resultado.lista.length && atual ? (
          <>
            {resultado.lista.length > 1 ? (
              <div className="traj-opcoes" role="tablist">
                {resultado.lista.map((t, i) => <button key={i} role="tab" aria-selected={i === sel} className={i === sel ? "on" : ""} onClick={() => setSel(i)}>{t.pernas.map((p) => p.line).join(" → ")}<small>{t.pernas.length === 1 ? "direto" : "1 troca"}</small></button>)}
              </div>
            ) : null}
            <Mapa t={atual} eu={busca?.eu ?? null} />
            <section className="traj-card melhor">
              <header><b>{sel === 0 ? "Melhor opção" : `Opção ${sel + 1}`}</b><span>{atual.pernas.length === 1 ? "Direto" : "1 troca"} · {atual.pernas.reduce((n, p) => n + p.paradas, 0)} pontos</span></header>
              <ol>
                {busca?.eu ? <li className="ape"><Icon name="pin" size={13} /><span>Caminhe {metros(atual.ape)} (cerca de {minutosAPe(atual.ape)} min) até o ponto <b>{atual.pernas[0].embarque.name}</b>.</span></li> : null}
                {atual.pernas.map((p, k) => (
                  <li key={k}>
                    <span className="badge">{p.line}</span>
                    <span>{k ? "Troque para o" : "Pegue o"} <b>{MODO_LABEL[p.modo]} {p.line}</b> sentido {p.headsign} em <b>{p.embarque.name}</b> e desça em <b>{p.descida.name}</b> ({p.paradas} {p.paradas === 1 ? "ponto" : "pontos"}).
                      {STOPS.some((x) => x.id === p.embarque.id) ? <Link to={`/ponto/${p.embarque.id}`}>Ver chegada no ponto</Link> : null}</span>
                  </li>
                ))}
              </ol>
            </section>
          </>
        ) : <p className="empty">{resultado.motivo}</p>
      ) : null}
      <p className="q3d-note">Caminho montado com todas as linhas e pontos do GTFS da SMTR{r ? ` (${r.L.length} sentidos de linha, ${r.P.length.toLocaleString("pt-BR")} pontos)` : ""}. O traçado no mapa liga os pontos da linha em ordem.</p>
    </div>
  );
}


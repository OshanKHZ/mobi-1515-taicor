import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import logo from "../assets/urca-logo-azul.svg";
import { Icon } from "../components/Icon";
import { registrar } from "../pedidos";
import { STOPS } from "../qr";
import { LINHAS, PARADAS, pertoDe, planejar, type Trajeto as T } from "../trajeto";

// Trajeto para quem ainda não está no ponto: de onde sai e para onde vai.
const metros = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`);

export function Trajeto() {
  const [origem, setOrigem] = useState("");
  const [destino, setDestino] = useState("");
  const [perto, setPerto] = useState<{ id: string; name: string; m: number }[] | null>(null);
  const [geo, setGeo] = useState("");
  const [busca, setBusca] = useState<{ o: string; d: string } | null>(null);

  const usarLocal = () => {
    if (!navigator.geolocation) return setGeo("Este navegador não informa a localização.");
    setGeo("Procurando sua localização…");
    navigator.geolocation.getCurrentPosition(
      (p) => { const l = pertoDe(p.coords.latitude, p.coords.longitude); setPerto(l); setOrigem(""); setGeo(l[0] && l[0].m > 3000 ? `O ponto conhecido mais perto fica a ${metros(l[0].m)}. A demonstração cobre só as linhas monitoradas.` : ""); },
      () => setGeo("Não foi possível usar sua localização. Escolha o ponto de saída."),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const resultado = useMemo<{ t: T; a?: number }[] | null>(() => {
    if (!busca) return null;
    if (perto && !busca.o) {
      const all = perto.flatMap((p) => planejar([p.id, p.name], busca.d).map((t) => ({ t, a: p.m })));
      return all.sort((x, y) => x.t.total + (x.a ?? 0) / 150 - (y.t.total + (y.a ?? 0) / 150)).slice(0, 3);
    }
    return planejar([busca.o], busca.d).map((t) => ({ t }));
  }, [busca, perto]);

  const pode = destino.trim().length > 1 && (origem.trim().length > 1 || !!perto);
  return (
    <div className="stop-page traj">
      <Link to="/"><img src={logo} alt="Urca" style={{ height: 22, width: "auto" }} /></Link>
      <div><h1>Para onde você vai?</h1><p style={{ color: "var(--muted)", marginTop: 6 }}>Diga de onde sai e para onde vai. A Urca monta o caminho com as linhas de ônibus.</p></div>
      <datalist id="paradas">{PARADAS.map((p) => <option key={p.id} value={p.name} />)}</datalist>
      <form className="traj-form" onSubmit={(e) => { e.preventDefault(); if (!pode) return; setBusca({ o: perto ? "" : origem.trim(), d: destino.trim() }); registrar({ stopId: perto?.[0]?.id ?? origem, stopName: perto?.[0]?.name ?? origem, kind: "destino", text: destino.trim(), served: true }); }}>
        <div className="traj-campos">
          <span className="traj-linha" aria-hidden="true"><i /><b /><i className="fim" /></span>
          <div className="traj-inputs">
            {perto ? (
              <div className="traj-local"><Icon name="pin" size={14} />Perto de você: {perto[0]?.name} ({metros(perto[0]?.m ?? 0)})<button type="button" onClick={() => setPerto(null)} aria-label="Escolher outro ponto de saída">×</button></div>
            ) : (
              <input list="paradas" value={origem} onChange={(e) => setOrigem(e.target.value)} placeholder="De onde você sai? (ponto ou rua)" aria-label="Origem" />
            )}
            <input list="paradas" value={destino} onChange={(e) => setDestino(e.target.value)} placeholder="Para onde você vai?" aria-label="Destino" />
          </div>
        </div>
        {!perto ? <button type="button" className="traj-gps" onClick={usarLocal}><Icon name="pin" size={13} />Usar minha localização</button> : null}
        {geo ? <small className="traj-geo">{geo}</small> : null}
        <button className="lg-entrar" disabled={!pode} style={{ marginTop: 4 }}>Ver trajeto</button>
      </form>

      {resultado ? (
        resultado.length ? (
          <div className="traj-res">
            {resultado.map(({ t, a }, i) => (
              <section key={i} className={"traj-card" + (i === 0 ? " melhor" : "")}>
                <header><b>{i === 0 ? "Melhor opção" : `Opção ${i + 1}`}</b><span>{t.pernas.length === 1 ? "Direto" : "1 baldeação"} · {t.pernas.reduce((n, p) => n + p.paradas, 0)} pontos</span></header>
                <ol>
                  {a !== undefined ? <li className="ape"><Icon name="pin" size={13} />Caminhe {metros(a)} até o ponto <b>{t.pernas[0].embarque.name}</b></li> : null}
                  {t.pernas.map((p, k) => (
                    <li key={k}>
                      <span className="badge">{p.line}</span>
                      <span>{k ? "Troque para o" : "Pegue o"} <b>{p.line}</b> sentido {p.headsign} em <b>{p.embarque.name}</b> e desça em <b>{p.descida.name}</b> ({p.paradas} {p.paradas === 1 ? "ponto" : "pontos"}).
                        {STOPS.some((x) => x.id === p.embarque.id) ? <Link to={`/ponto/${p.embarque.id}`}>Ver chegada no ponto</Link> : null}</span>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        ) : <p className="empty">Nenhuma linha conhecida liga esses pontos. A demonstração cobre as linhas {LINHAS.join(", ")}.</p>
      ) : null}
      <p className="q3d-note">Caminho montado com a sequência de pontos de cada linha no GTFS da SMTR. Na demonstração: linhas {LINHAS.join(", ")}.</p>
    </div>
  );
}

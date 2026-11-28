import { useEffect, useMemo, useState } from "react";
import { alertGeo, alertReplay, listAlerts } from "../api/client";
import { prepare, queue, type Approaching } from "../eta";

// Pista em perspectiva com os próximos ônibus andando em fila até o ponto,
// e a lista ordenada por tempo de chegada. Dados: GPS do replay da SMTR.

const ROAD_M = 3000; // trecho mostrado na pista, em metros
const MAX_SHOWN = 5;
const WARMUP = 120; // a conta usa a posição de 90 s antes, então começa depois disso

const eta = (s: number) => (s < 60 ? "chegando" : `${Math.round(s / 60)} min`);
const km = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`);
const clock = (epoch: number) => new Date(epoch * 1000).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" });

type Prepared = ReturnType<typeof prepare>;

export function BusQueue({ stopId }: { stopId: string }) {
  const [lines, setLines] = useState<Prepared[] | null>(null);
  const [start, setStart] = useState(0);
  const [span, setSpan] = useState(0);
  const [t, setT] = useState(0);
  const [speed, setSpeed] = useState(1);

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
        if (found.length && replay.start !== s) continue; // só junta linhas da mesma janela de replay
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
    const id = setInterval(() => setT((x) => (x + speed >= span ? WARMUP : x + speed)), 1000);
    return () => clearInterval(id);
  }, [lines, span, speed]);

  const q: Approaching[] = useMemo(() => (lines?.length ? queue(lines, t) : []), [lines, t]);
  const shown = q.filter((b) => b.seconds <= 3600).slice(0, MAX_SHOWN); // mais de 1 h não ajuda quem está no ponto

  if (!lines) return <div className="q3d-wrap"><div className="skel" style={{ height: 240, borderRadius: 18 }} /></div>;
  if (!lines.length) return null;

  return (
    <section className="q3d-wrap" aria-label="Próximos ônibus">
      <div className="q3d-head">
        <b>Próximos ônibus</b>
        <span>
          <i className="q3d-live" />Replay {clock(start + t)}
          <button onClick={() => setSpeed((s) => (s === 1 ? 10 : 1))} aria-label="Velocidade do replay">{speed}×</button>
        </span>
      </div>
      <div className="q3d" aria-hidden="true">
        <div className="q3d-sky" />
        <div className="q3d-road">
          <div className={"q3d-dash" + (speed > 1 ? " fast" : "")} />
          {shown.filter((b) => b.meters <= ROAD_M).map((b, i) => (
            <div key={b.id} className={"q3d-bus" + (i === 0 ? " first" : "") + (i % 2 ? " right" : " left")} style={{ bottom: `${(b.meters / ROAD_M) * 86 + 8}%`, left: i % 2 ? "64%" : "36%" }}>
              <div className="q3d-bus-body">
                <span className="q3d-sign">{b.line}</span>
                <span className="q3d-glass" />
                <span className="q3d-lights"><i /><i /></span>
              </div>
              <div className="q3d-tag">{eta(b.seconds)}</div>
            </div>
          ))}
        </div>
        <div className="q3d-stop"><span>Você está aqui</span></div>
        {!shown.length ? <div className="q3d-empty">Nenhum ônibus vindo agora</div> : null}
      </div>
      <ol className="q3d-list">
        {shown.map((b, i) => (
          <li key={b.id} className={i === 0 ? "first" : ""}>
            <span className="q3d-n">{i + 1}º</span>
            <span className="badge">{b.line}</span>
            <span className="q3d-dir">sentido {b.direction}<small>{km(b.meters)} · {Math.round(b.kmh)} km/h</small></span>
            <b>{eta(b.seconds)}</b>
          </li>
        ))}
        {!shown.length ? <li className="empty-li">As linhas deste ponto estão sem ônibus a caminho neste momento.</li> : null}
      </ol>
      <p className="q3d-note">Estimativa pela distância no trajeto e a velocidade de cada ônibus, com o GPS da SMTR em replay.</p>
    </section>
  );
}

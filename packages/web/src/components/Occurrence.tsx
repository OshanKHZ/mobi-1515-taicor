// Evidência do caso materializado pelo engine: conexão em risco (esperar vs
// sair) e qualidade do sinal GPS. Todos os números vêm do caso ou da API.
import { useState } from "react";
import { simulateWait, USING_MOCK } from "../api/client";
import type { Alert, Occurrence, SignalQuality, WaitSimulation } from "../api/types";
import { clock, minutes } from "../format";

type Connection = Extract<Occurrence, { kind: "connection_at_risk" }>;
type Headway = Extract<Occurrence, { kind: "headway_gap" }>;

const SIGNAL: Record<SignalQuality, { label: string; tone: string; text: string }> = {
  ok: { label: "GPS em dia", tone: "green", text: "O ônibus mais próximo antes do ponto mandou posição recente, então o intervalo não é falha de sinal." },
  possible_gps_gap: { label: "Possível lacuna de GPS", tone: "amber", text: "A última posição do ônibus mais próximo é antiga: ele pode estar mais perto do ponto do que o GPS mostra." },
  no_vehicle_upstream: { label: "Nenhum ônibus antes do ponto", tone: "red", text: "Nenhum ônibus da linha aparece no trecho antes do ponto. Pode faltar ônibus ou o GPS pode estar desligado." },
};

export function Signal({ occ }: { occ: Headway }) {
  const s = SIGNAL[occ.signal_quality];
  const v = occ.nearest_upstream_vehicle;
  return (
    <div className="card fade">
      <div className="card-head"><strong>Qualidade do sinal</strong><span className={"pill-s " + s.tone} style={{ marginLeft: "auto" }}><i />{s.label}</span></div>
      <div className="card-sec">
        {v ? (
          <p>Ônibus mais próximo antes do ponto: <span className="kbd">{v.vehicle_id}</span> a {(v.distance_to_stop_m / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km, última posição às {clock(v.fix_at, true)} ({v.fix_age_seconds} s antes do replay).</p>
        ) : null}
        <p style={{ color: "var(--muted)", marginTop: 4 }}>{s.text} GPS antigo pode esconder um ônibus que já está chegando.</p>
      </div>
    </div>
  );
}

const HOLDS = USING_MOCK ? null : [1, 3, 5];

export function Connection({ occ, alert, saving, onApprove }: { occ: Connection; alert: Alert; saving: boolean; onApprove: () => void }) {
  const [sim, setSim] = useState<WaitSimulation>(occ.simulation);
  const [loading, setLoading] = useState<number | null>(null);
  const [error, setError] = useState("");
  const alt = occ.alternative;
  const { feeder: f, connecting: c } = occ;

  const hold = async (n: number) => {
    setLoading(n); setError("");
    try { setSim(await simulateWait(occ.id, n)); }
    catch (e) { setError(String((e as Error).message ?? e)); }
    finally { setLoading(null); }
  };

  return (
    <>
      <div className="opener">
        <span><small>Vigia · {clock(occ.as_of)}</small>Conexão {f.line} → {c.line} perdida na {occ.stop_name}</span>
      </div>
      <p className="fade">
        A {f.line} chegou às {clock(occ.feeder_arrived_at, true)}; a {c.line} ({c.headsign}) saiu às {clock(occ.connecting_departed_at, true)}, {minutes(occ.missed_by_seconds)} antes.
        A próxima {c.line} só sai às {clock(occ.next_connecting_at, true)}: {minutes(occ.wait_for_next_seconds)} de espera no ponto.
      </p>

      <div className="card fade">
        <div className="card-head"><strong>Quem vai para {occ.destination_name}</strong>{alt.gtfs_confirms ? <span className="tag blue">GTFS confirma</span> : null}</div>
        <div className="card-sec compare">
          <div className="option best">
            <small>{alt.action}</small>
            <b>{clock(alt.arrival_at_destination)}</b>
            <span>chega em {occ.destination_name}</span>
          </div>
          <div className="option">
            <small>Esperar a próxima {c.line}</small>
            <b>{clock(alt.arrival_waiting_next_connecting)}</b>
            <span>chega em {occ.destination_name}</span>
          </div>
        </div>
        <div className="card-sec"><strong>Continuar na {f.line} economiza {minutes(alt.saves_seconds)}.</strong></div>
      </div>

      <div className="card fade">
        <div className="card-head"><strong>E se a {c.line} tivesse esperado?</strong></div>
        <div className="card-actions" role="group" aria-label={`Minutos segurando a ${c.line}`}>
          {(HOLDS ?? [sim.hold_minutes]).map((n) => (
            <button key={n} className={"btn" + (sim.hold_minutes === n ? " primary" : "")} aria-pressed={sim.hold_minutes === n} disabled={loading !== null} onClick={() => hold(n)}>
              Segurar {n} min
            </button>
          ))}
        </div>
        <dl className="card-sec kv">
          <dt>Saída</dt><dd>{clock(sim.held_departure_at, true)} em vez de {clock(occ.connecting_departed_at, true)}</dd>
          <dt>Baldeação</dt><dd>{sim.transfer_ok ? "Dá tempo" : `Não dá: a ${f.line} chega depois`}</dd>
          <dt>Ganho</dt><dd>{minutes(sim.gain_seconds_per_transfer)} para cada pessoa que faz a baldeação</dd>
          <dt>Custo</dt><dd>{minutes(sim.delay_seconds_per_connecting_rider)} de atraso para cada pessoa já na {c.line}</dd>
          <dt>Equilíbrio</dt>
          <dd>{sim.break_even_riders_per_transfer != null
            ? `Compensa se houver até ${sim.break_even_riders_per_transfer.toLocaleString("pt-BR")} pessoas na ${c.line} para cada baldeação`
            : "Sem ganho, não compensa segurar"}</dd>
        </dl>
        <div className="card-sec" style={{ color: "var(--muted)" }}>
          Pessoas são estimativa, não medição: a base registra passagens de ônibus, não embarques.
          {USING_MOCK ? " Outros tempos de espera só com a API ligada." : null}
        </div>
        {error ? <p role="alert" className="card-sec" style={{ color: "#b42318" }}>{error}</p> : null}
      </div>

      <div className="card fade">
        <div className="card-head"><span className="kbd">{f.line}</span><strong>Aviso para a {occ.stop_name}</strong>
          <span className={"tag" + (alert.status === "approved" ? " blue" : alert.status === "rejected" ? " red" : "")}>
            {alert.status === "approved" ? "Publicado" : alert.status === "rejected" ? "Rejeitado" : "Rascunho"}
          </span>
        </div>
        <div className="card-sec">{alert.message ?? alert.proposal}</div>
        {alert.status === "pending" ? (
          <div className="card-actions"><button className="btn primary" disabled={saving} onClick={onApprove}>Aprovar e publicar</button></div>
        ) : null}
      </div>
    </>
  );
}

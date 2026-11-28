// Dados de demonstração para montar a interface antes de a API estar ligada.
// Nada daqui pode ir para a entrega como se fosse resultado ao vivo.
import demo from "../data/demo.json";
import { lerConfig } from "../conta";
import { isHeadway, type Alert, type Geo, type InvestigationEvent, type Notice, type Occurrence, type Replay, type WaitSimulation } from "./types";

// Os casos vêm direto do engine (mesmos JSON que a API serve), sem copiar números.
const cases = Object.fromEntries(
  Object.values(import.meta.glob<Occurrence>("../../../engine/cases/caso-*.json", { eager: true, import: "default" })).map((c) => [c.id, c]),
);

export async function getOccurrence(id: string): Promise<Occurrence | null> {
  await wait(100);
  return cases[id] ?? null;
}

// Sem a API só existe a simulação materializada pelo engine (hold de 3 min).
export async function simulateWait(id: string, holdMinutes: number): Promise<WaitSimulation> {
  await wait(150);
  const c = cases[id];
  if (c?.kind !== "connection_at_risk") throw new Error("Simulação só existe para conexões");
  if (c.simulation.hold_minutes !== holdMinutes) throw new Error("Outros tempos de espera só com a API ligada");
  return c.simulation;
}

// Casos e geometria gerados a partir dos dados da SMTR fornecidos pela
// organização (GPS, GTFS e passagens históricas). O caso 371 usa o replay das
// 10h56 do caso adicional; os demais, a janela de 21/11 às 11h10.
const alerts: Alert[] = (demo as { alerts: Alert[] }).alerts.map((a) => ({ ...a }));

export async function alertGeo(id: string): Promise<Geo | null> {
  await wait(100);
  return (demo as unknown as { geo: Record<string, Geo> }).geo[id] ?? null;
}

// Carregado sob demanda: só quem abre o replay baixa as posições.
export async function alertReplay(id: string): Promise<Replay | null> {
  const all = (await import("../data/replay.json")).default as unknown as Record<string, Replay>;
  return all[id] ?? null;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Decisões ficam no navegador para valerem em todas as abas: a Central aprova
// numa aba e a página do ponto (aberta pelo QR, em outra aba) já mostra o aviso.
const DEC_KEY = "urca.decisoes.v1";
type Decisao = Pick<Alert, "status" | "message" | "reviewed_at">;
function loadDecisions() {
  let saved: Record<string, Decisao> = {};
  try { saved = JSON.parse(localStorage.getItem(DEC_KEY) ?? "{}"); } catch { /* sem armazenamento */ }
  for (const a of alerts) if (saved[a.id]) Object.assign(a, saved[a.id]);
}
function saveDecision(a: Alert) {
  try {
    const saved = JSON.parse(localStorage.getItem(DEC_KEY) ?? "{}") as Record<string, Decisao>;
    saved[a.id] = { status: a.status, message: a.message, reviewed_at: a.reviewed_at };
    localStorage.setItem(DEC_KEY, JSON.stringify(saved));
  } catch { /* sem armazenamento: vale só nesta aba */ }
}

export async function listAlerts(): Promise<Alert[]> {
  await wait(150);
  loadDecisions();
  // Regra do Vigia definida em Configurações: só vira caso o intervalo acima do limiar.
  const { limiar, minimoMin } = lerConfig();
  // Casos de conexão (sem intervalo) não passam por esse filtro.
  const passa = (a: Alert) => a.gap_seconds == null || a.median_seconds == null || (a.gap_seconds / a.median_seconds >= limiar && a.gap_seconds >= minimoMin * 60);
  return alerts.filter((a) => a.status !== "pending" || passa(a)).map((a) => ({ ...a }));
}

export async function reviewAlert(id: string, decision: "approved" | "rejected", message?: string): Promise<Alert> {
  await wait(200);
  const a = alerts.find((x) => x.id === id);
  if (!a) throw new Error("Alerta não encontrado");
  a.status = decision;
  a.message = decision === "approved" ? message || a.proposal : null;
  a.reviewed_at = new Date().toISOString();
  saveDecision(a);
  return { ...a };
}

export async function stopNotices(stopId: string): Promise<Notice[]> {
  await wait(150);
  loadDecisions();
  return alerts
    .filter((a) => a.stop_id === stopId && a.status === "approved" && a.message)
    .map((a) => ({ line: a.line, direction: a.direction, stop_name: a.stop_name, replay_time: a.replay_time, message: a.message! }));
}

export async function investigate(id: string, onEvent: (e: InvestigationEvent) => void, signal?: AbortSignal) {
  const a = alerts.find((x) => x.id === id);
  if (!a || !isHeadway(a)) throw new Error("Alerta não encontrado");
  const min = (s: number) => `${Math.floor(s / 60)}min${String(s % 60).padStart(2, "0")}s`;
  const script: [number, InvestigationEvent][] = [
    [500, { type: "text", agent: "investigador", text: `O normal dessa linha nesse ponto é um ônibus a cada ${Math.round(a.median_seconds / 60)} minutos, então o intervalo passou do dobro. Antes de sugerir um aviso, vou conferir se faltou ônibus de verdade ou se foi falha de GPS.` }],
    [400, { type: "group", id: "g1", agent: "investigador", title: "Investigador consultou os dados" }],
    [300, { type: "tool_start", id: "t1", group: "g1", source: "GPS", tool: "onibus_da_linha", label: a.line }],
    [900, { type: "tool_end", id: "t1" }],
    [200, { type: "tool_start", id: "t2", group: "g1", source: "GPS", tool: "onibus_sem_tracado", label: `perto do ${a.stop_name}` }],
    [900, { type: "tool_end", id: "t2" }],
    [200, { type: "tool_start", id: "t3", group: "g1", source: "GPS", tool: "idade_do_sinal", label: "dos ônibus da linha" }],
    [900, { type: "tool_end", id: "t3" }],
    [300, { type: "thinking", seconds: 5, tokens: 137 }],
    [1200, { type: "text", agent: "investigador", text: "Os ônibus da linha estão transmitindo normalmente e nenhum passou escondido. O intervalo é real. Passei as evidências para o Revisor." }],
    [400, { type: "group", id: "g2", agent: "revisor", title: "Revisor conferiu, com outro modelo" }],
    [300, { type: "tool_start", id: "t4", group: "g2", source: "", tool: "", label: "Releu as evidências" }],
    [900, { type: "tool_end", id: "t4" }],
    [200, { type: "tool_start", id: "t5", group: "g2", source: "", tool: "", label: "Escreveu o aviso" }],
    [1100, { type: "tool_end", id: "t5" }],
    [300, { type: "text", agent: "revisor", text: "Aviso pronto. Nada é publicado até você aprovar." }],
    [300, {
      type: "draft",
      draft: {
        title: `Aviso para o ${a.stop_name}`,
        rows: [
          { label: "Sem passar", value: min(a.gap_seconds) },
          { label: "Normal", value: min(a.median_seconds) },
          { label: "Sentido", value: a.direction },
        ],
        steps: [
          `Publicar na página do ponto ${a.stop_name}`,
          "Publicar nos pontos seguintes do mesmo sentido",
          `Retirar o aviso quando um ${a.line} passar pelo ponto`,
        ],
        message: a.proposal,
      },
    }],
    [0, { type: "done" }],
  ];
  for (const [delay, ev] of script) {
    await wait(delay);
    if (signal?.aborted) return;
    onEvent(ev);
  }
}

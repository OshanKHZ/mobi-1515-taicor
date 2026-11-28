// Ponto único de acesso aos dados. Enquanto a API não estiver ligada, usa os
// dados de demonstração. Para ligar a API real: VITE_USE_MOCK=false.
import { accessToken, clearSession } from "../conta";
import * as mock from "./mock";
import type { Alert, Geo, InvestigationEvent, Notice, Occurrence, Replay, WaitSimulation } from "./types";

export const USING_MOCK = import.meta.env.VITE_USE_MOCK === "true";
const BASE = import.meta.env.VITE_API_URL ?? "";

function headers(): HeadersInit {
  const token = accessToken();
  return { "content-type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) };
}

async function json<T>(res: Response): Promise<T> {
  if (res.status === 401) clearSession();
  if (res.status === 409) throw new Error("A ocorrência mudou. Recarregue o caso antes de decidir.");
  if (!res.ok) throw new Error(`Erro ${res.status} ao falar com a API`);
  return res.json() as Promise<T>;
}

export async function listAlerts(): Promise<Alert[]> {
  if (USING_MOCK) return mock.listAlerts();
  return json(await fetch(`${BASE}/api/alerts`, { headers: headers() }));
}

export async function reviewAlert(id: string, decision: "approved" | "rejected", message?: string, version?: number): Promise<Alert> {
  if (USING_MOCK) return mock.reviewAlert(id, decision, message);
  return json(
    await fetch(`${BASE}/api/alerts/${encodeURIComponent(id)}/review`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ decision, proposal_version: version, message: decision === "approved" ? message : undefined }),
    }),
  );
}

export async function stopNotices(stopId: string): Promise<Notice[]> {
  if (USING_MOCK) return mock.stopNotices(stopId);
  return json(await fetch(`${BASE}/api/stops/${encodeURIComponent(stopId)}/notices`));
}

// Caso materializado pelo engine; null quando o alerta não tem caso (404).
export async function getOccurrence(id: string): Promise<Occurrence | null> {
  if (USING_MOCK) return mock.getOccurrence(id);
  const res = await fetch(`${BASE}/api/occurrences/${encodeURIComponent(id)}`);
  if (res.status === 404) return null;
  return json(res);
}

export async function simulateWait(id: string, holdMinutes: number): Promise<WaitSimulation> {
  if (USING_MOCK) return mock.simulateWait(id, holdMinutes);
  return json(
    await fetch(`${BASE}/api/simulations/wait`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ occurrence_id: id, hold_minutes: holdMinutes }),
    }),
  );
}

export async function alertGeo(id: string): Promise<Geo | null> {
  if (USING_MOCK) return mock.alertGeo(id);
  const res = await fetch(`${BASE}/api/alerts/${encodeURIComponent(id)}/geo`, { headers: headers() });
  return res.ok ? (res.json() as Promise<Geo>) : null;
}

// Rota GET /api/alerts/{id}/replay ainda não existe no servidor.
export async function alertReplay(id: string): Promise<Replay | null> {
  if (USING_MOCK) return mock.alertReplay(id);
  const res = await fetch(`${BASE}/api/alerts/${encodeURIComponent(id)}/replay`, { headers: headers() });
  return res.ok ? (res.json() as Promise<Replay>) : null;
}

interface InvestigationResult {
  recommendation: "publish_alert" | "needs_verification" | "no_action";
  proposal_version: number | null;
  rationale: string;
  alert_draft: { title: string; body: string };
  evidence_used: { tool: string; summary: string }[];
}

export async function investigate(id: string, onEvent: (event: InvestigationEvent) => void, signal?: AbortSignal) {
  if (USING_MOCK) {
    await mock.investigate(id, onEvent, signal);
    return;
  }
  const result = await json<InvestigationResult>(await fetch(`${BASE}/api/investigations`, {
    method: "POST", headers: headers(), signal, body: JSON.stringify({ occurrence_id: id }),
  }));
  onEvent({ type: "text", agent: "investigador", text: result.rationale });
  if (result.recommendation === "publish_alert" && result.proposal_version != null) {
    onEvent({ type: "draft", draft: {
      title: result.alert_draft.title, message: result.alert_draft.body,
      rows: result.evidence_used.map(({ tool, summary }) => ({ label: tool, value: summary })),
      steps: result.evidence_used.map(({ tool }) => tool),
    } });
  }
  onEvent({ type: "done" });
  return result.proposal_version;
}

// Volta a demonstração ao começo: casos pendentes, sem pedidos, QR e acessos.
export function resetDemo() {
  for (const k of ["urca.decisoes.v1", "urca.pedidos.v1", "urca.qr.v1", "urca.config.v1"]) {
    try { localStorage.removeItem(k); } catch { /* sem armazenamento */ }
  }
  window.location.reload();
}

export interface FleetSnapshot {
  line: string;
  received_minute_utc: string | null;
  latest_fix_at: string | null;
  partial: boolean;
  from_cache: boolean;
  state: "available" | "updating" | "source_unavailable";
  freshness: "recent" | "stale" | "unknown";
  observations: { id_veiculo: string; latitude: number; longitude: number; datetime: string }[];
}

export async function liveFleet(line: string, signal: AbortSignal): Promise<FleetSnapshot> {
  return json(await fetch(`${BASE}/api/fleet/lines/${encodeURIComponent(line)}/positions`, { signal }));
}

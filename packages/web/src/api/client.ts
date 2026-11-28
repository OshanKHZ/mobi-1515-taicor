// Ponto único de acesso aos dados. Enquanto a API não estiver ligada, usa os
// dados de demonstração. Para ligar a API real: VITE_USE_MOCK=false.
import * as mock from "./mock";
import type { Alert, Geo, InvestigationEvent, Notice, Occurrence, Replay, WaitSimulation } from "./types";

export const USING_MOCK = import.meta.env.VITE_USE_MOCK !== "false";
const BASE = import.meta.env.VITE_API_URL ?? "";

function headers(): HeadersInit {
  const token = sessionStorage.getItem("review_token");
  return { "content-type": "application/json", ...(token ? { "x-review-token": token } : {}) };
}

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`Erro ${res.status} ao falar com a API`);
  return res.json() as Promise<T>;
}

export async function listAlerts(): Promise<Alert[]> {
  if (USING_MOCK) return mock.listAlerts();
  return json(await fetch(`${BASE}/api/alerts`, { headers: headers() }));
}

export async function reviewAlert(id: string, decision: "approved" | "rejected", message?: string): Promise<Alert> {
  if (USING_MOCK) return mock.reviewAlert(id, decision, message);
  return json(
    await fetch(`${BASE}/api/alerts/${encodeURIComponent(id)}/review`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({ decision, message: decision === "approved" ? message : undefined }),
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

// Lê a investigação em fluxo: uma linha JSON por evento (NDJSON).
export async function investigate(id: string, onEvent: (e: InvestigationEvent) => void, signal?: AbortSignal) {
  if (USING_MOCK) return mock.investigate(id, onEvent, signal);
  const res = await fetch(`${BASE}/api/alerts/${encodeURIComponent(id)}/investigate`, { method: "POST", headers: headers(), signal });
  if (!res.ok || !res.body) throw new Error(`Erro ${res.status} ao iniciar a investigação`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) if (line.trim()) onEvent(JSON.parse(line) as InvestigationEvent);
  }
  if (buffer.trim()) onEvent(JSON.parse(buffer) as InvestigationEvent);
}

// Volta a demonstração ao começo: casos pendentes, sem pedidos, QR e acessos.
export function resetDemo() {
  for (const k of ["urca.decisoes.v1", "urca.pedidos.v1", "urca.qr.v1", "urca.config.v1"]) {
    try { localStorage.removeItem(k); } catch { /* sem armazenamento */ }
  }
  window.location.reload();
}

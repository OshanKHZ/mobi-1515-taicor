// Contrato entre o front e a API. Os campos de Alert e Notice seguem a tabela
// `alerts` e as rotas que já existem em packages/server/main.py.

export type AlertStatus = "pending" | "approved" | "rejected";

export interface Alert {
  id: string;
  line: string;
  direction: string;
  stop_id: string;
  stop_name: string;
  replay_time: string; // "10:56" ou "10:56:00"
  gap_seconds: number;
  median_seconds: number;
  proposal: string;
  status: AlertStatus;
  message: string | null;
  reviewed_at: string | null;
}

export interface Notice {
  line: string;
  direction: string;
  stop_name: string;
  replay_time: string;
  message: string;
}

export type AgentName = "vigia" | "investigador" | "revisor" | "supervisor";

export interface Draft {
  title: string;
  rows: { label: string; value: string }[];
  steps: string[];
  message: string;
}

export interface Question {
  title: string;
  options: string[];
}

// Eventos que a investigação envia, um por linha (NDJSON), em
// POST /api/alerts/{id}/investigate. Esta rota ainda NÃO existe no servidor.
export type InvestigationEvent =
  | { type: "text"; agent: AgentName; text: string }
  | { type: "group"; id: string; agent: AgentName; title: string }
  | { type: "tool_start"; id: string; group: string; source: string; tool: string; label: string }
  | { type: "tool_end"; id: string }
  | { type: "thinking"; seconds: number; tokens: number }
  | { type: "draft"; draft: Draft }
  | { type: "question"; agent: AgentName; text: string; question: Question }
  | { type: "done" };

// Geometria de um caso para o mapa: traçado da linha, ponto afetado e ônibus
// no instante do replay. Rota GET /api/alerts/{id}/geo ainda NÃO existe.
export interface Geo {
  shape: [number, number][]; // [lat, lon]
  stop: { lat: number; lon: number; name: string };
  stops?: { id: string; name: string; lat: number; lon: number }[]; // pontos da linha, na ordem do trajeto
  vehicles: { id: string; lat: number; lon: number; age: number }[];
}

// Posições dos ônibus ao longo do tempo, para o replay animado.
// `p` é uma lista de [segundos desde start, lat, lon].
export interface Replay {
  start: number; // epoch em segundos
  end: number;
  vehicles: { id: string; p: [number, number, number][] }[];
}

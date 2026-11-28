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
  gap_seconds: number | null; // null em alertas de conexão (scope "connection")
  median_seconds: number | null;
  scope?: "stop" | "connection";
  proposal: string;
  proposal_version?: number;
  status: AlertStatus;
  message: string | null;
  reviewed_at: string | null;
}

export type HeadwayAlert = Alert & { gap_seconds: number; median_seconds: number };
export const isHeadway = (a: Alert): a is HeadwayAlert => a.gap_seconds != null && a.median_seconds != null;

export type SignalQuality = "ok" | "possible_gps_gap" | "no_vehicle_upstream";

// Simulação "segurar o ônibus de conexão N minutos" (POST /api/simulations/wait).
export interface WaitSimulation {
  hold_minutes: number;
  held_departure_at: string;
  transfer_ok: boolean;
  gain_seconds_per_transfer: number;
  delay_seconds_per_connecting_rider: number;
  break_even_riders_per_transfer: number | null;
}

// Caso materializado pelo engine (GET /api/occurrences/{id}). Só os campos que a UI lê.
export type Occurrence =
  | {
      id: string;
      kind: "headway_gap";
      as_of: string;
      signal_quality: SignalQuality;
      nearest_upstream_vehicle: { vehicle_id: string; fix_at: string; fix_age_seconds: number; distance_to_stop_m: number } | null;
      note: string;
    }
  | {
      id: string;
      kind: "connection_at_risk";
      as_of: string;
      stop_name: string;
      destination_name: string;
      feeder: { line: string; headsign: string };
      connecting: { line: string; headsign: string };
      connecting_departed_at: string;
      feeder_arrived_at: string;
      next_connecting_at: string;
      missed_by_seconds: number;
      wait_for_next_seconds: number;
      alternative: {
        action: string;
        gtfs_confirms: boolean;
        arrival_at_destination: string;
        arrival_waiting_next_connecting: string;
        saves_seconds: number;
      };
      simulation: WaitSimulation;
      note: string;
    };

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

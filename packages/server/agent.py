"""Investigation agent: reads evidence through tools and proposes; a person decides.

Every tool is read-only over the cases materialized by packages/engine. Publishing only
happens through POST /api/reviews, which the agent cannot call. When Claude is not
configured, fails, refuses or does not submit a proposal, a deterministic investigation
runs the same tools and builds the proposal from the detector output.
"""
import json
import os
from datetime import datetime
from typing import Any, Callable

import anthropic

from engine.simulate import wait_vs_transfer

MODEL = "claude-opus-5-5"
MAX_TURNS = 8
SYSTEM = """Você investiga ocorrências de ônibus para a Central de Mobilidade do Rio, em replay (o horário simulado é o `as_of` da ocorrência).
Use as ferramentas para conferir a evidência antes de propor qualquer coisa. Você nunca publica avisos: só propõe, e uma pessoa da central decide.
Recomende `needs_verification` quando a evidência for fraca ou o GPS indicar lacuna (o ônibus pode estar mais perto do que o último registro mostra), e `no_action` quando não houver problema para o passageiro.
O aviso é para quem está no ponto: português simples, até 2 frases, com linha, ponto e sentido, o que fazer, sem prometer horário exato.
Passagens são cruzamentos de veículos reconstruídos do GPS; não dizem quantas pessoas foram afetadas.
Termine chamando `submit_proposal` uma única vez."""

TOOLS: list[dict[str, Any]] = [
    {
        "name": "get_recent_passages",
        "description": "Passagens de ônibus registradas num ponto até o horário do replay, com intervalo atual vs mediana e qualidade do sinal GPS. Para um ponto de conexão, devolve as passagens da linha que alimenta e da linha de conexão.",
        "input_schema": {
            "type": "object",
            "properties": {
                "stop_id": {"type": "string"},
                "direction": {"type": "string", "description": "Sentido/destino da linha, se conhecido; vazio se não."},
                "as_of": {"type": "string", "description": "Horário do replay, ISO 8601."},
            },
            "required": ["stop_id", "direction", "as_of"],
            "additionalProperties": False,
        },
    },
    {
        "name": "get_vehicle_positions",
        "description": "Ônibus de uma linha que ainda vão chegar ao ponto no sentido do traçado, com idade do último GPS e chegada prevista. Use para saber se o intervalo é atraso real ou lacuna de GPS.",
        "input_schema": {
            "type": "object",
            "properties": {"line": {"type": "string"}, "as_of": {"type": "string"}},
            "required": ["line", "as_of"],
            "additionalProperties": False,
        },
    },
    {
        "name": "get_route_serves_stop",
        "description": "Consulta o GTFS: em quais sentidos a linha passa pelo ponto e se passa por ele depois de outro ponto (por exemplo, se dá para continuar no mesmo ônibus até o destino).",
        "input_schema": {
            "type": "object",
            "properties": {
                "line": {"type": "string"},
                "stop_id": {"type": "string"},
                "after_stop_id": {"type": "string", "description": "Ponto de origem; vazio para ignorar a ordem."},
            },
            "required": ["line", "stop_id", "after_stop_id"],
            "additionalProperties": False,
        },
    },
    {
        "name": "simulate_wait",
        "description": "Simula segurar o ônibus de conexão por alguns minutos: se a baldeação passa a funcionar, quanto tempo cada pessoa que troca ganha e quanto atrasa quem já está a bordo.",
        "input_schema": {
            "type": "object",
            "properties": {"connection_id": {"type": "string"}, "minutes": {"type": "number"}},
            "required": ["connection_id", "minutes"],
            "additionalProperties": False,
        },
    },
    {
        "name": "submit_proposal",
        "description": "Entrega a proposta final para revisão humana. Não publica nada.",
        "input_schema": {
            "type": "object",
            "properties": {
                "recommendation": {"type": "string", "enum": ["publish_alert", "needs_verification", "no_action"]},
                "alert_draft": {
                    "type": "object",
                    "properties": {"title": {"type": "string"}, "body": {"type": "string"}},
                    "required": ["title", "body"],
                    "additionalProperties": False,
                },
                "confidence": {"type": "number", "description": "0 a 1"},
                "evidence_used": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {"tool": {"type": "string"}, "summary": {"type": "string"}},
                        "required": ["tool", "summary"],
                        "additionalProperties": False,
                    },
                },
                "rationale": {"type": "string"},
            },
            "required": ["recommendation", "alert_draft", "confidence", "evidence_used", "rationale"],
            "additionalProperties": False,
        },
    },
]
for _tool in TOOLS:
    _tool["strict"] = True


def hhmm(iso: str) -> str:
    return datetime.fromisoformat(iso).strftime("%Hh%M")


class Toolbox:
    """Read-only tools over materialized cases; records every call for the evidence trail."""

    def __init__(self, cases: dict, arrivals: dict, routes: dict):
        self.cases, self.arrivals, self.routes = cases, arrivals, routes
        self.calls: list[dict[str, Any]] = []

    def run(self, name: str, params: dict[str, Any]) -> dict[str, Any]:
        handler: Callable[..., dict] | None = {
            "get_recent_passages": self.get_recent_passages,
            "get_vehicle_positions": self.get_vehicle_positions,
            "get_route_serves_stop": self.get_route_serves_stop,
            "simulate_wait": self.simulate_wait,
        }.get(name)
        if handler is None:
            raise ValueError(f"Unknown tool {name}")
        result = handler(**params)
        self.calls.append({"tool_name": name, "params": params, "summary": json.dumps(result, ensure_ascii=False)[:2000]})
        return result

    def get_recent_passages(self, stop_id: str, direction: str = "", as_of: str = "") -> dict:
        for case in self.cases.values():
            if case["stop_id"] != stop_id:
                continue
            if case["kind"] == "headway_gap":
                return {
                    "line": case["line"], "stop_name": case["stop_name"], "direction": case["direction"],
                    "as_of": case["as_of"], "passages": [p for p in case["passages"] if not as_of or p <= as_of],
                    "seconds_since_last_passage": case["gap_seconds"], "median_headway_seconds": case["median_seconds"],
                    "signal_quality": case["signal_quality"], "nearest_vehicle_before_stop": case["nearest_upstream_vehicle"],
                }
            return {
                "stop_name": case["stop_name"], "as_of": case["as_of"],
                f"{case['connecting']['line']}_departed_at": case["connecting_departed_at"],
                f"{case['feeder']['line']}_arrived_at": case["feeder_arrived_at"],
                f"next_{case['connecting']['line']}_at": case["next_connecting_at"],
                "missed_by_seconds": case["missed_by_seconds"], "wait_for_next_seconds": case["wait_for_next_seconds"],
                "connection_id": case["id"], "destination": case["destination_name"],
            }
        return {"found": False, "stop_id": stop_id}

    def get_vehicle_positions(self, line: str, as_of: str = "") -> dict:
        boards = [a for a in self.arrivals.values() if a["line"] == line]
        if not boards:
            return {"found": False, "line": line}
        now = datetime.fromisoformat(boards[0]["as_of"])
        return {
            "line": line,
            "as_of": boards[0]["as_of"],
            "stops": [
                {
                    "stop_name": b["stop_name"], "direction": b["direction"],
                    "vehicles_heading_to_stop": [
                        {**v, "gps_age_seconds": round((now - datetime.fromisoformat(v["gps_updated_at"])).total_seconds())}
                        for v in b["arrivals"]
                    ],
                }
                for b in boards
            ],
        }

    def get_route_serves_stop(self, line: str, stop_id: str, after_stop_id: str = "") -> dict:
        found = []
        for shape in self.routes.get(line, []):
            order = [s["stop_id"] for s in shape["stops"]]
            if stop_id not in order:
                continue
            entry = {"headsign": shape["headsign"], "stop_name": shape["stops"][order.index(stop_id)]["stop_name"]}
            if after_stop_id:
                entry["serves_after_origin"] = after_stop_id in order and order.index(after_stop_id) < order.index(stop_id)
            found.append(entry)
        return {"line": line, "stop_id": stop_id, "serves": bool(found), "directions": found}

    def simulate_wait(self, connection_id: str, minutes: float) -> dict:
        case = self.cases.get(connection_id)
        if not case or case["kind"] != "connection_at_risk":
            return {"found": False, "connection_id": connection_id}
        return {**wait_vs_transfer(case, max(0.0, min(float(minutes), 30.0))), "alternative": case["alternative"]}


def brief(case: dict) -> str:
    keys = ["id", "kind", "title", "as_of", "stop_id", "stop_name", "line", "direction", "destination_stop_id", "destination_name"]
    facts = {k: case[k] for k in keys if k in case}
    if case["kind"] == "connection_at_risk":
        facts["feeder_line"], facts["connecting_line"] = case["feeder"]["line"], case["connecting"]["line"]
    return f"Investigue esta ocorrência detectada pelo motor e proponha o que a central deve fazer.\n{json.dumps(facts, ensure_ascii=False)}"


def with_claude(case: dict, tools: Toolbox, client: anthropic.Anthropic) -> dict | None:
    """Tool-use loop; returns the submitted proposal or None (caller falls back)."""
    messages: list[dict[str, Any]] = [{"role": "user", "content": brief(case)}]
    for _ in range(MAX_TURNS):
        response = client.beta.messages.create(
            model=MODEL,
            max_tokens=16000,
            system=SYSTEM,
            tools=TOOLS,
            messages=messages,
            thinking={"type": "adaptive"},
            output_config={"effort": "medium"},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
        if response.stop_reason != "tool_use":
            return None  # end_turn without a proposal, refusal or max_tokens
        messages.append({"role": "assistant", "content": response.content})
        results = []
        for block in response.content:
            if block.type != "tool_use":
                continue
            if block.name == "submit_proposal":
                return {**block.input, "model": response.model}
            try:
                content, error = json.dumps(tools.run(block.name, block.input), ensure_ascii=False), False
            except (TypeError, ValueError, KeyError) as exc:
                content, error = f"Erro: {exc}", True
            results.append({"type": "tool_result", "tool_use_id": block.id, "content": content, "is_error": error})
        messages.append({"role": "user", "content": results})
    return None


def deterministic(case: dict, tools: Toolbox) -> dict:
    """Same tools in a fixed order; proposal from the detector rules."""
    if case["kind"] == "headway_gap":
        passages = tools.run("get_recent_passages", {"stop_id": case["stop_id"], "direction": case["direction"], "as_of": case["as_of"]})
        vehicles = tools.run("get_vehicle_positions", {"line": case["line"], "as_of": case["as_of"]})
        quality = passages["signal_quality"]
        gap_min, median_min = round(case["gap_seconds"] / 60), round(case["median_seconds"] / 60)
        upcoming = [v for s in vehicles.get("stops", []) for v in s["vehicles_heading_to_stop"]]
        nxt = f" O próximo ônibus deve chegar por volta de {hhmm(upcoming[0]['eta'])}." if upcoming else ""
        recommendation, confidence = ("publish_alert", 0.8) if quality == "ok" else ("needs_verification", 0.5)
        return {
            "recommendation": recommendation,
            "alert_draft": {
                "title": f"{case['line']} com intervalo maior que o normal no {case['stop_name']}",
                "body": f"A linha {case['line']}, sentido {case['direction']}, está há {gap_min} minutos sem passar no {case['stop_name']} (o normal é cerca de {median_min} min).{nxt}",
            },
            "confidence": confidence,
            "evidence_used": [
                {"tool": "get_recent_passages", "summary": f"{len(passages['passages'])} passagens; {case['gap_seconds']} s sem passagem vs mediana {case['median_seconds']} s; sinal {quality}."},
                {"tool": "get_vehicle_positions", "summary": f"{len(upcoming)} ônibus a caminho do ponto."},
            ],
            "rationale": "Intervalo acima de 2× a mediana. " + ("GPS do ônibus mais próximo está atualizado, então é atraso real." if quality == "ok" else "GPS pode estar com lacuna; confirmar antes de publicar."),
        }
    feeder, connecting = case["feeder"]["line"], case["connecting"]["line"]
    tools.run("get_recent_passages", {"stop_id": case["stop_id"], "direction": "", "as_of": case["as_of"]})
    route = tools.run("get_route_serves_stop", {"line": feeder, "stop_id": case["destination_stop_id"], "after_stop_id": case["stop_id"]})
    sim = tools.run("simulate_wait", {"connection_id": case["id"], "minutes": 3})
    stays = any(d.get("serves_after_origin") for d in route["directions"])
    wait_min = round(case["wait_for_next_seconds"] / 60)
    return {
        "recommendation": "publish_alert" if stays else "needs_verification",
        "alert_draft": {
            "title": f"Conexão {feeder} → {connecting} em {case['stop_name']}",
            "body": f"Quem vem na {feeder} para {case['destination_name']}: continue na {feeder}, que passa por lá. A próxima {connecting} só sai daqui a cerca de {wait_min} minutos."
            if stays else f"A próxima {connecting} sai daqui a cerca de {wait_min} minutos.",
        },
        "confidence": 0.8 if stays else 0.4,
        "evidence_used": [
            {"tool": "get_recent_passages", "summary": f"{feeder} chegou {case['missed_by_seconds']} s depois da {connecting}; próxima {connecting} em {case['wait_for_next_seconds']} s."},
            {"tool": "get_route_serves_stop", "summary": f"GTFS: {feeder} {'passa' if stays else 'não passa'} por {case['destination_name']} depois de {case['stop_name']}."},
            {"tool": "simulate_wait", "summary": f"Segurar a {connecting} 3 min: ganho de {sim['gain_seconds_per_transfer']} s por baldeação, atraso de 180 s para quem está a bordo."},
        ],
        "rationale": f"Continuar na {feeder} evita a espera e não depende de segurar a {connecting}; o número de pessoas que fariam a troca é desconhecido.",
    }


def investigate(case: dict, tools: Toolbox, client: anthropic.Anthropic | None = None) -> dict:
    reason = None
    if client is None and os.environ.get("ANTHROPIC_API_KEY"):
        client = anthropic.Anthropic(timeout=60, max_retries=1)
    proposal = None
    if client is None:
        reason = "ANTHROPIC_API_KEY not configured"
    else:
        try:
            proposal = with_claude(case, tools, client)
            reason = None if proposal else "model did not submit a proposal"
        except anthropic.APIError as exc:
            reason = f"Claude unavailable: {type(exc).__name__}"
    if proposal is None:
        proposal = {**deterministic(case, tools), "model": None}
    mode = "deterministic" if reason else "agent"
    return {"occurrence_id": case["id"], **proposal, "mode": mode, "fallback_reason": reason}

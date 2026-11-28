from statistics import median


def inspect_route_gps(alert, max_gps_age=120):
    evidence = alert.get("evidence") or {}
    return {"tool": "inspect_route_gps", "age_seconds": evidence.get("gps_age_seconds"), "limit_seconds": max_gps_age}


def investigate(alert, *, max_gps_age=120):
    """Investigate a recorded headway using evidence available at detection time."""
    evidence = alert.get("evidence") or {}
    steps = []
    passages = sorted(evidence.get("passages", []))
    intervals = [b - a for a, b in zip(passages, passages[1:])]
    steps.append({"tool": "inspect_stop_passages", "intervals_seconds": intervals})
    if len(intervals) < 2 or round(median(intervals)) != alert["median_seconds"]:
        return {"decision": "verify", "reason": "insufficient_passage_history", "steps": steps}

    age = evidence.get("gps_age_seconds")
    steps.append({"tool": "inspect_route_gps", "age_seconds": age, "limit_seconds": max_gps_age})
    if age is None or age > max_gps_age:
        return {"decision": "verify", "reason": "stale_route_gps", "steps": steps}

    message = (
        f"Às {alert['observed_time']:%Hh%M}, a linha {alert['line']} estava há "
        f"{alert['gap_seconds'] // 60} minutos sem passagem registrada no ponto "
        f"{alert['stop_name']}, sentido {alert['direction']}."
    )
    return {"decision": "propose", "reason": "observed_headway_gap", "steps": steps, "message": message}


def verification_note(assessment, trace):
    """Build the reviewer note using only evidence returned by inspected tools."""
    for step in trace:
        if step["tool"] == "inspect_route_gps":
            age, limit = step["age_seconds"], step["limit_seconds"]
            if age is None:
                return "Falta o horário da última posição GPS. Confira os registros da linha e do sentido."
            if age > limit:
                return (
                    f"O último GPS tem {age} s de idade. O limite é {limit} s. "
                    "Confira se chegou uma posição mais recente para a linha nesse sentido."
                )
        if step["tool"] == "inspect_stop_passages":
            count = len(step["intervals_seconds"])
            if count < 2:
                return "Há menos de dois intervalos registrados. Confira as últimas passagens neste ponto e sentido."
            if assessment["reason"] == "insufficient_passage_history":
                return "Os intervalos consultados divergem da mediana do alerta. Confira as passagens usadas no cálculo."
    return "Confira as passagens no ponto e a atualização do GPS antes de decidir sobre o aviso."

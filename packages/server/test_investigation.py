import json
import unittest
from datetime import time
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from pydantic import ValidationError

from investigations.config import TRIAGE_DIR, load_triage

from investigations.agent import run_agent
from investigations.assessment import investigate


def call(name, **arguments):
    return {"id": f"call_{name}", "type": "function",
            "function": {"name": name, "arguments": json.dumps(arguments)}}


class InvestigationTests(unittest.TestCase):
    def setUp(self):
        self.alert = {
            "line": "X", "stop_name": "Test", "direction": "North", "observed_time": time(8),
            "gap_seconds": 180, "median_seconds": 60,
            "evidence": {"passages": [10, 70, 130], "gps_age_seconds": 30},
        }

    def test_stale_gps_requires_verification(self):
        self.alert["evidence"]["gps_age_seconds"] = 121
        self.assertEqual(investigate(self.alert)["decision"], "verify")

    def test_missing_history_stops_investigation(self):
        self.alert["evidence"] = {}
        result = investigate(self.alert)
        self.assertEqual(result["reason"], "insufficient_passage_history")
        self.assertEqual(len(result["steps"]), 1)

    def test_model_must_consult_both_sources_before_proposing(self):
        assessment = investigate(self.alert)
        early = run_agent(self.alert, assessment, lambda _: call("propose_notice"))
        self.assertEqual(early["decision"], "verify")
        choices = iter(["inspect_route_gps", "inspect_stop_passages", "propose_notice"])
        checked = run_agent(self.alert, assessment, lambda _: call(next(choices)))
        self.assertEqual(checked["decision"], "propose")

    def test_unknown_tool_is_rejected_when_loading_manifest(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp)
            manifest = (TRIAGE_DIR / "agent.yaml").read_text(encoding="utf-8")
            (path / "agent.yaml").write_text(manifest.replace("inspect_route_gps:", "publish_notice:"), encoding="utf-8")
            with self.assertRaises(ValidationError):
                load_triage(path)

    def test_prompt_and_call_budget_come_from_configuration(self):
        config, prompt = load_triage()
        limited = config.model_copy(update={"limits": config.limits.model_copy(update={"max_calls": 1})})

        def inspect(messages):
            self.assertEqual(messages[0]["content"], prompt)
            return call("inspect_stop_passages")

        with patch("investigations.agent.CONFIG", limited):
            result = run_agent(self.alert, investigate(self.alert), inspect)
        self.assertEqual(result["reason"], "investigation_limit")
        self.assertEqual(result["decision"], "verify")

    def test_verification_records_reason_after_inspection(self):
        def choose(messages):
            if len(messages) == 2:
                return call("inspect_route_gps")
            self.assertEqual(messages[-1]["tool_call_id"], messages[-2]["tool_calls"][0]["id"])
            return call("request_verification", reason="Conferir o sinal do terminal.")

        self.alert["evidence"]["gps_age_seconds"] = 600
        result = run_agent(self.alert, investigate(self.alert), choose)
        self.assertEqual(result["decision"], "verify")
        self.assertIn("600 s", result["verification_reason"])
        self.assertIn("120 s", result["verification_reason"])
        self.assertEqual(result["steps"][-1]["reason"], "Conferir o sinal do terminal.")

    def test_invalid_arguments_never_produce_a_proposal(self):
        for invalid in [call("request_verification"), call("request_verification", reason="  "),
                        call("inspect_route_gps", route="X"), call("unknown")]:
            with self.subTest(invalid=invalid):
                result = run_agent(self.alert, investigate(self.alert), lambda _: invalid)
                self.assertEqual(result["reason"], "invalid_tool_call")

    def test_repeated_inspection_is_not_a_human_request(self):
        result = run_agent(self.alert, investigate(self.alert), lambda _: call("inspect_stop_passages"))
        self.assertEqual(result["reason"], "repeated_tool_call")

    def test_sparse_history_keeps_route_gps_available(self):
        self.alert["evidence"]["passages"] = [10, 70]
        choices = iter([call("inspect_route_gps"), call("inspect_stop_passages"),
                        call("request_verification", reason="Conferir passagens.")])
        result = run_agent(self.alert, investigate(self.alert), lambda _: next(choices))
        self.assertEqual(result["reason"], "verification_requested")
        self.assertIn("menos de dois intervalos", result["verification_reason"])
        self.assertEqual(result["steps"][0]["age_seconds"], 30)

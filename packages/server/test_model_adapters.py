import io
import json
import os
import unittest
from unittest.mock import MagicMock, patch

from fastapi import HTTPException

from alerts.routes import investigate_alert
from investigations.agent import ARGUMENTS, CONFIG
from inference.model_adapters import make_selector


class AdapterTests(unittest.TestCase):
    def test_protocols_carry_calls_and_tool_results(self):
        for provider in ("groq", "ollama"):
            with self.subTest(provider=provider), patch.dict(os.environ, {"GROQ_API_KEY": "test-token"}, clear=True):
                config = CONFIG.model_copy(update={"model": CONFIG.model.model_copy(update={
                    "provider": provider, "id": "test-model", "temperature": 0,
                })})
                select = make_selector(config, ARGUMENTS)
                fn = {"name": "inspect_route_gps", "arguments": "{}"}
                call = {"id": "first", "type": "function", "function": fn}
                messages = [{"role": "assistant", "content": None, "tool_calls": [call]},
                            {"role": "tool", "tool_call_id": "first", "content": "{}"}]
                if provider == "ollama":
                    response = {"message": {"tool_calls": [{"function": {**fn, "arguments": {}}}]}}
                else:
                    response = {"choices": [{"message": {"tool_calls": [call]}}]}
                with patch("inference.model_adapters.urlopen", return_value=io.BytesIO(json.dumps(response).encode())) as post:
                    self.assertEqual(select(messages)["function"], fn)
                request = post.call_args.args[0]
                payload = json.loads(request.data)
                self.assertEqual(payload["model"], "test-model")
                if provider == "ollama":
                    self.assertEqual(request.full_url, "http://localhost:11434/api/chat")
                    self.assertIsNone(request.get_header("Authorization"))
                    self.assertEqual(payload["messages"][-1]["tool_name"], fn["name"])
                else:
                    self.assertEqual(request.full_url, "https://api.groq.com/openai/v1/chat/completions")
                    self.assertEqual(request.get_header("Authorization"), "Bearer test-token")
                    self.assertEqual(payload["messages"][-1]["tool_call_id"], "first")

    def test_missing_model_does_not_persist_a_rules_result(self):
        connection = MagicMock()
        connection.return_value.__enter__.return_value.execute.return_value.fetchone.return_value = {"status": "pending"}
        with patch.dict(os.environ, {}, clear=True), patch("alerts.routes.connect", connection):
            with self.assertRaises(HTTPException) as error:
                investigate_alert("test")
        self.assertEqual(error.exception.status_code, 503)
        self.assertEqual(connection.call_count, 1)

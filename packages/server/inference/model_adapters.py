import json
import os
from urllib.error import URLError

from urllib.request import Request, urlopen

from .model_port import ModelUnavailable, ToolSelector
from .providers import PROVIDERS


def make_selector(config, schemas) -> ToolSelector:
    provider = PROVIDERS.get(config.model.provider)
    if provider is None:
        raise ModelUnavailable(f"Unknown inference provider: {config.model.provider}")
    model = config.model.id

    if not model or not model.strip():
        raise ModelUnavailable("Configure model.id in the agent manifest")

    headers = {"Content-Type": "application/json", "User-Agent": "CentralMobilidade/0.1"}
    if provider.api_key_env:
        token = os.getenv(provider.api_key_env)
        if not token:
            raise ModelUnavailable(f"Configure {provider.api_key_env}")
        headers["Authorization"] = f"Bearer {token}"
    tool_specs = [{"type": "function", "function": {
        "name": name, "description": description, "parameters": schemas[name].model_json_schema(),
    }} for name, description in config.tools.items()]

    def post(path, payload):
        request = Request(provider.base_url.rstrip("/") + path, json.dumps(payload).encode(), headers)
        try:
            with urlopen(request, timeout=config.limits.timeout_seconds) as response:
                return json.load(response)
        except (URLError, TimeoutError, OSError) as exc:
            raise ModelUnavailable("Triage model is unavailable") from exc

    def chat_completions(messages):
        payload = {"model": model, "messages": messages, "tool_choice": "required",
                   "parallel_tool_calls": False, "tools": tool_specs, "max_completion_tokens": config.limits.max_output_tokens}
        if config.model.temperature is not None:
            payload["temperature"] = config.model.temperature
        response = post("/chat/completions", payload)
        calls = response["choices"][0]["message"]["tool_calls"]
        if len(calls) != 1:
            raise ValueError("Expected one tool call")
        return calls[0]

    def ollama(messages):
        history = []
        names = {}
        for message in messages:
            if message.get("tool_calls"):
                call = message["tool_calls"][0]
                name = call["function"]["name"]
                names[call["id"]] = name
                history.append({"role": "assistant", "content": "", "tool_calls": [{"function": {
                    "name": name, "arguments": json.loads(call["function"]["arguments"]),
                }}]})
            elif message["role"] == "tool":
                history.append({"role": "tool", "tool_name": names[message["tool_call_id"]],
                                "content": message["content"]})
            else:
                history.append(message)
        payload = {"model": model, "messages": history, "tools": tool_specs, "stream": False}
        payload["options"] = {"num_predict": config.limits.max_output_tokens}
        if config.model.temperature is not None:
            payload["options"]["temperature"] = config.model.temperature
        calls = post("/api/chat", payload)["message"].get("tool_calls", [])
        if len(calls) != 1:
            raise ValueError("Expected one tool call")
        fn = calls[0]["function"]
        return {"id": f"step_{len(history)}", "type": "function",
                "function": {"name": fn["name"], "arguments": json.dumps(fn["arguments"])}}

    return {"chat_completions": chat_completions, "ollama": ollama}[provider.protocol]

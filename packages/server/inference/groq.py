import json
import os
from typing import Literal

import httpx
from jsonschema import ValidationError, validate
from pydantic import BaseModel, Field


class Model(BaseModel):
    provider: Literal["groq"]
    id: str = Field(min_length=1)
    temperature: float = Field(ge=0, le=2)


class Limits(BaseModel):
    max_turns: int = Field(ge=1, le=16)
    timeout_seconds: int = Field(gt=0)
    max_output_tokens: int = Field(gt=0)


class AgentConfig(BaseModel):
    name: str
    model: Model
    limits: Limits


class ModelUnavailable(Exception):
    pass


def groq_proposal(config, prompt, brief, tools, run_tool):
    schemas = {tool["name"]: tool["input_schema"] for tool in tools}
    functions = [{"type": "function", "function": {"name": t["name"], "description": t["description"],
                  "parameters": t["input_schema"]}} for t in tools]
    history = [{"role": "system", "content": prompt}, {"role": "user", "content": brief}]
    consulted = set()
    try:
        with httpx.Client(base_url="https://api.groq.com/openai/v1/", timeout=config.limits.timeout_seconds,
                          headers={"Authorization": "Bearer " + os.environ["GROQ_API_KEY"]}) as client:
            for _ in range(config.limits.max_turns):
                response = client.post("chat/completions", json={
                    "model": config.model.id, "temperature": config.model.temperature,
                    "max_completion_tokens": config.limits.max_output_tokens, "tools": functions,
                    "messages": history, "tool_choice": "required", "parallel_tool_calls": False,
                })
                response.raise_for_status()
                calls = response.json()["choices"][0]["message"]["tool_calls"]
                if len(calls) != 1:
                    raise ModelUnavailable("Expected a single tool call")
                call = calls[0]
                name = call["function"]["name"]
                args = json.loads(call["function"]["arguments"])
                validate(args, schemas[name])
                if name == "submit_proposal":
                    cited = {item["tool"] for item in args["evidence_used"]}
                    if not cited or not cited.issubset(consulted) or not 0 <= args["confidence"] <= 1:
                        raise ModelUnavailable("Proposal lacks verified tool references")
                    return args
                result = run_tool(name, args)
                consulted.add(name)
                history.extend([{"role": "assistant", "content": None, "tool_calls": calls},
                                {"role": "tool", "tool_call_id": call["id"], "content": json.dumps(result)}])
    except (httpx.HTTPError, KeyError, IndexError, ValueError, TypeError, ValidationError) as exc:
        raise ModelUnavailable(f"Groq unavailable: {type(exc).__name__}") from exc
    raise ModelUnavailable("Investigation turn limit reached")

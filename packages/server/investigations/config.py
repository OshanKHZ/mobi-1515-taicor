from pathlib import Path
from typing import Annotated, Literal, get_args

import yaml
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

TRIAGE_DIR = Path(__file__).resolve().parent / "agents" / "triage"
Description = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
Tool = Literal["inspect_stop_passages", "inspect_route_gps", "request_verification", "propose_notice"]


class ModelSettings(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    provider: str = Field(pattern=r"^[a-z][a-z0-9_]*$")
    id: Annotated[Description, Field(pattern=r"^[^$s{}]+$")]
    temperature: float | None = Field(default=None, ge=0, le=2, allow_inf_nan=False)


class Limits(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    max_calls: int = Field(gt=0)
    max_output_tokens: int = Field(gt=0)
    timeout_seconds: int = Field(gt=0)


class TriageConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Literal["triage"]
    model: ModelSettings
    limits: Limits
    tools: dict[Tool, Description] = Field(min_length=1)

    @model_validator(mode="after")
    def check_tools(self):
        if set(self.tools) != set(get_args(Tool)):
            raise ValueError("Triage requires all four supported tools")
        return self


def load_triage(directory: Path = TRIAGE_DIR):
    config = TriageConfig.model_validate(yaml.safe_load((directory / "agent.yaml").read_text(encoding="utf-8")))
    prompt = (directory / "system.md").read_text(encoding="utf-8").strip()
    if not prompt:
        raise ValueError("Triage system prompt is empty")
    return config, prompt

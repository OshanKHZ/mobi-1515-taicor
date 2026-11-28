from dataclasses import dataclass
from typing import Literal


@dataclass(frozen=True)
class Provider:
    base_url: str
    protocol: Literal["chat_completions", "ollama"]
    api_key_env: str | None = None


PROVIDERS = {
    "groq": Provider("https://api.groq.com/openai/v1", "chat_completions", "GROQ_API_KEY"),
    "ollama": Provider("http://localhost:11434", "ollama"),
}

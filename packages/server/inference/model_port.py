from typing import Protocol


class ModelUnavailable(Exception):
    pass


class ToolSelector(Protocol):
    def __call__(self, messages: list[dict]) -> dict: ...

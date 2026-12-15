"""
One tool registry for both the chat agent and the live voice agent.

A tool is an async function returning ToolResult, registered with a JSON-ish
parameter spec. From that one definition we produce:
  * Gemini function declarations (Live API and generateContent)
  * a safe dispatcher: unknown tool / bad args / provider failure all become
    a ToolResult with an `error`, never an exception into the voice socket
"""
from __future__ import annotations

import asyncio
import inspect
import logging
from dataclasses import dataclass, field
from typing import Any, Awaitable, Callable, Dict, List, Optional

from services.providers.base import ProviderUnavailable, ToolResult

logger = logging.getLogger(__name__)

TOOL_TIMEOUT_S = 25

_TYPES = {"string": "STRING", "integer": "INTEGER", "number": "NUMBER", "boolean": "BOOLEAN"}


@dataclass
class Param:
    type: str                      # string | integer | number | boolean
    description: str
    required: bool = False
    enum: Optional[List[str]] = None
    default: Any = None


@dataclass
class Tool:
    name: str
    description: str
    params: Dict[str, Param]
    fn: Callable[..., Awaitable[ToolResult]]
    tags: List[str] = field(default_factory=list)

    def declaration(self) -> dict:
        props = {}
        for name, p in self.params.items():
            spec = {"type": _TYPES[p.type], "description": p.description}
            if p.enum:
                spec["enum"] = p.enum
            props[name] = spec
        decl = {"name": self.name, "description": self.description}
        if not props:  # Gemini rejects an OBJECT schema with no properties
            return decl
        decl["parameters"] = {"type": "OBJECT", "properties": props}
        required = [n for n, p in self.params.items() if p.required]
        if required:
            decl["parameters"]["required"] = required
        return decl

    def coerce(self, args: Dict[str, Any]) -> Dict[str, Any]:
        """Validate and coerce model-supplied args; raise ValueError on bad input."""
        out = {}
        for name, p in self.params.items():
            value = args.get(name)
            if value is None or value == "":
                if p.required:
                    raise ValueError(f"missing required argument '{name}'")
                if p.default is not None:
                    out[name] = p.default
                continue
            try:
                if p.type == "integer":
                    value = int(float(value))
                elif p.type == "number":
                    value = float(value)
                elif p.type == "boolean":
                    value = value if isinstance(value, bool) else str(value).lower() in ("1", "true", "yes")
                else:
                    value = str(value).strip()
            except (TypeError, ValueError):
                raise ValueError(f"argument '{name}' should be {p.type}")
            if p.enum and value not in p.enum:
                raise ValueError(f"argument '{name}' must be one of {p.enum}")
            out[name] = value
        return out


class ToolRegistry:
    def __init__(self) -> None:
        self._tools: Dict[str, Tool] = {}

    def tool(self, name: str, description: str, tags: Optional[List[str]] = None, **params: Param):
        def wrap(fn):
            if not inspect.iscoroutinefunction(fn):
                raise TypeError(f"tool {name} must be async")
            self._tools[name] = Tool(name, description, params, fn, tags or [])
            return fn
        return wrap

    def get(self, name: str) -> Optional[Tool]:
        return self._tools.get(name)

    def names(self) -> List[str]:
        return list(self._tools)

    def declarations(self, names: Optional[List[str]] = None) -> List[dict]:
        tools = self._tools.values() if names is None else [self._tools[n] for n in names if n in self._tools]
        return [t.declaration() for t in tools]

    async def run(self, name: str, args: Optional[Dict[str, Any]] = None) -> ToolResult:
        tool = self._tools.get(name)
        if tool is None:
            return ToolResult(data={"error": "unknown_tool", "tool": name}, speak="I don't have that tool.")
        try:
            kwargs = tool.coerce(args or {})
        except ValueError as exc:
            return ToolResult(data={"error": "bad_arguments", "detail": str(exc)}, speak=f"I need more detail: {exc}.")
        try:
            return await asyncio.wait_for(tool.fn(**kwargs), TOOL_TIMEOUT_S)
        except asyncio.TimeoutError:
            logger.warning("tool %s timed out", name)
            return ToolResult(data={"error": "timeout"}, speak="That source is taking too long to answer right now.")
        except ProviderUnavailable as exc:
            logger.warning("tool %s: provider unavailable: %s", name, exc)
            return ToolResult(
                data={"error": "provider_unavailable", "detail": str(exc)},
                speak="That live data source isn't answering right now. Please try again in a minute.",
            )
        except Exception:
            logger.exception("tool %s crashed", name)
            return ToolResult(data={"error": "tool_failed"}, speak="Something went wrong while fetching that.")


registry = ToolRegistry()

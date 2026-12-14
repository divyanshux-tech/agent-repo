"""
/api/v2/guide — the keyless travel-guide tools over HTTP.

Thin by design: the same registry backs the chat agent and the live voice
agent, so the frontend, chat and voice all get identical answers.
"""
from typing import Any, Dict

from fastapi import APIRouter, Body, HTTPException

from services.tools import registry

router = APIRouter(tags=["Guide"])


@router.get("/tools")
async def list_tools():
    """Gemini-style function declarations for every tool."""
    return {"tools": registry.declarations()}


@router.post("/tools/{name}")
async def run_tool(name: str, args: Dict[str, Any] = Body(default_factory=dict)):
    if registry.get(name) is None:
        raise HTTPException(status_code=404, detail=f"Unknown tool '{name}'")
    result = await registry.run(name, args)
    return result.to_dict()

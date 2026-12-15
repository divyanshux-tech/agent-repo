"""Shared tools for the chat and live voice agents. Importing registers them."""
from services.tools import (  # noqa: F401  (importing registers the tools)
    companion_tools, explore_tools, guide_tools, live_tools, rail_tools, travel_tools, trip_tools,
)
from services.tools.registry import registry

__all__ = ["registry"]

"""Tracing configuration shared by local and EdgeOne runtimes."""

import os
from pathlib import Path

from agents import set_tracing_disabled, set_tracing_export_api_key
from dotenv import load_dotenv

from ._logger import create_logger

logger = create_logger("trace")
_TRUE_VALUES = {"1", "true", "yes", "on"}


def _as_bool(raw: str | None) -> bool:
    return (raw or "").strip().lower() in _TRUE_VALUES


def configure_tracing() -> bool:
    """Apply ENABLE_TRACE / OPENAI_API_KEY and return whether tracing is enabled."""
    load_dotenv(Path(__file__).resolve().parent.parent / ".env", override=False)

    enabled = _as_bool(os.getenv("ENABLE_TRACE", "false"))
    api_key = (os.getenv("OPENAI_API_KEY") or "").strip()

    if not enabled:
        set_tracing_disabled(True)
        return False

    if not api_key:
        set_tracing_disabled(True)
        logger.warn("ENABLE_TRACE=true but OPENAI_API_KEY is not set; tracing disabled")
        return False

    set_tracing_export_api_key(api_key)
    set_tracing_disabled(False)
    logger.log("Tracing enabled (OpenAI export)")
    return True

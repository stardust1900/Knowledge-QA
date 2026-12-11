"""History transformation shared by the local FastAPI server.

The rules are copied from `cloud-functions/history/index.py` so the EdgeOne
cloud function stays untouched while local `/history` returns identical bubbles.
"""

from __future__ import annotations

from typing import Any


def _get(obj: Any, name: str, default: Any = None) -> Any:
    if isinstance(obj, dict):
        return obj.get(name, default)
    return getattr(obj, name, default)


def _flatten_content(content: Any) -> str:
    if isinstance(content, list):
        texts: list[str] = []
        for part in content:
            if isinstance(part, dict) and part.get("text"):
                texts.append(str(part["text"]))
        return "\n".join(texts)
    if isinstance(content, str):
        return content
    return ""


def _to_history_message(message: Any) -> tuple[dict[str, Any], str | None] | None:
    role = _get(message, "role")
    if role not in ("user", "assistant"):
        return None

    metadata = _get(message, "metadata") or {}
    if _get(metadata, "item_type") not in (None, "message"):
        return None

    content = _get(message, "content") or {}
    text = _flatten_content(_get(content, "content"))
    if not text:
        return None

    created_at = _get(message, "created_at", 0) or 0
    item: dict[str, Any] = {
        "id": str(_get(message, "message_id") or f"{role}-{created_at}"),
        "role": role,
        "content": text,
        "timestamp": created_at if isinstance(created_at, int) else 0,
    }
    return item, _get(metadata, "run_id")


def _merge_assistant_fragments(items: list[tuple[dict[str, Any], str | None]]) -> list[dict[str, Any]]:
    items.sort(key=lambda pair: pair[0].get("timestamp", 0))
    merged: list[dict[str, Any]] = []
    last_run_id: str | None = None

    for msg, run_id in items:
        same_run_assistant = (
            bool(merged)
            and run_id is not None
            and run_id == last_run_id
            and merged[-1]["role"] == "assistant"
            and msg["role"] == "assistant"
        )
        if same_run_assistant:
            merged[-1]["content"] += "\n\n" + msg["content"]
        else:
            merged.append(dict(msg))
            last_run_id = run_id
    return merged


def to_history_messages(messages: list[Any]) -> list[dict[str, Any]]:
    visible = [pair for message in messages if (pair := _to_history_message(message))]
    return _merge_assistant_fragments(visible)

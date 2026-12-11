"""File-backed session compatible with the OpenAI Agents SDK Session interface."""

from __future__ import annotations

import json
import time
import uuid
from pathlib import Path
from types import SimpleNamespace
from typing import Any

SESSION_DIR = Path(__file__).resolve().parent.parent / ".local" / "sessions"


class LocalSession:
    """Minimal async Session that persists items as JSON under `.local/sessions/`."""

    session_settings = None

    def __init__(self, conversation_id: str, session_dir: Path = SESSION_DIR) -> None:
        safe_id = "".join(ch for ch in conversation_id if ch.isalnum() or ch in "-_") or "default"
        self.session_id = conversation_id
        self._path = session_dir / f"{safe_id}.json"
        self._path.parent.mkdir(parents=True, exist_ok=True)
        self._entries: list[dict[str, Any]] = []
        self._load()

    def _load(self) -> None:
        if not self._path.exists():
            return
        try:
            data = json.loads(self._path.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            data = []
        if isinstance(data, list):
            self._entries = [entry for entry in data if isinstance(entry, dict)]

    def _save(self) -> None:
        self._path.write_text(
            json.dumps(self._entries, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

    async def get_items(self, limit: int | None = None) -> list[dict[str, Any]]:
        items = [entry.get("content", {}) for entry in self._entries]
        if limit is not None and limit > 0:
            items = items[-limit:]
        return items

    async def add_items(self, items: list[dict[str, Any]]) -> None:
        run_id = f"run_{uuid.uuid4().hex[:12]}"
        created_at = int(time.time() * 1000)
        for item in items:
            if not isinstance(item, dict):
                continue
            item_type = item.get("type", "message")
            role = item.get("role") or ("assistant" if item_type in ("function_call", "function_call_output") else "user")
            self._entries.append(
                {
                    "role": role,
                    "content": item,
                    "metadata": {
                        "agent_sdk_session": True,
                        "item_type": item_type,
                        "run_id": run_id,
                    },
                    "message_id": item.get("id") or f"msg_{uuid.uuid4().hex[:12]}",
                    "created_at": created_at,
                }
            )
        self._save()

    async def pop_item(self) -> dict[str, Any] | None:
        if not self._entries:
            return None
        entry = self._entries.pop()
        self._save()
        content = entry.get("content")
        return content if isinstance(content, dict) else None

    async def clear_session(self) -> None:
        self._entries = []
        self._save()

    def get_messages(self) -> list[Any]:
        """Return message-like objects for the shared history transformation."""
        return [
            SimpleNamespace(
                role=entry.get("role"),
                content=entry.get("content"),
                metadata=entry.get("metadata") or {},
                message_id=entry.get("message_id"),
                created_at=entry.get("created_at", 0),
            )
            for entry in self._entries
        ]

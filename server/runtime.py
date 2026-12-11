"""Local runtime adapter that mirrors the EdgeOne Makers context contract."""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
from pathlib import Path
from types import SimpleNamespace
from typing import Any

from .session import SESSION_DIR, LocalSession


@dataclass
class RequestLike:
    body: dict[str, Any]
    signal: asyncio.Event


class StoreLike:
    def __init__(self, session_dir: Path = SESSION_DIR) -> None:
        self._session_dir = session_dir
        self._sessions: dict[str, LocalSession] = {}

    def openai_session(self, conversation_id: str) -> LocalSession:
        session = self._sessions.get(conversation_id)
        if session is None:
            session = LocalSession(conversation_id, self._session_dir)
            self._sessions[conversation_id] = session
        return session

    def get_messages(self, conversation_id: str) -> list[Any]:
        return self.openai_session(conversation_id).get_messages()


class UtilsLike:
    def __init__(self, signals: dict[str, asyncio.Event]) -> None:
        self._signals = signals

    def abort_active_run(self, conversation_id: str) -> Any:
        signal = self._signals.get(conversation_id)
        if signal is None:
            return SimpleNamespace(aborted=False)
        if not signal.is_set():
            signal.set()
        return SimpleNamespace(aborted=True)


@dataclass
class LocalRuntimeContext:
    conversation_id: str
    request: RequestLike
    store: StoreLike
    utils: UtilsLike


class LocalRuntime:
    """Creates context objects duck-typed to what the EdgeOne handlers expect."""

    def __init__(self, session_dir: Path = SESSION_DIR) -> None:
        self._signals: dict[str, asyncio.Event] = {}
        self.store = StoreLike(session_dir)
        self.utils = UtilsLike(self._signals)

    def get_signal(self, conversation_id: str) -> asyncio.Event:
        signal = self._signals.get(conversation_id)
        if signal is None:
            signal = asyncio.Event()
            self._signals[conversation_id] = signal
        return signal

    def create_context(self, conversation_id: str, body: dict[str, Any]) -> LocalRuntimeContext:
        return LocalRuntimeContext(
            conversation_id=conversation_id,
            request=RequestLike(body=body, signal=self.get_signal(conversation_id)),
            store=self.store,
            utils=self.utils,
        )

"""Minimal stdlib tests for the local runtime adapter."""

from __future__ import annotations

import asyncio
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from server.history import to_history_messages  # noqa: E402
from server.runtime import LocalRuntime  # noqa: E402
from server.session import LocalSession  # noqa: E402


class LocalSessionTest(unittest.TestCase):
    def test_round_trip(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            session = LocalSession("conv-1", Path(tmp))
            item = {"role": "user", "content": [{"type": "input_text", "text": "你好"}]}
            asyncio.run(session.add_items([item]))

            items = asyncio.run(session.get_items())
            self.assertEqual(items, [item])

            messages = to_history_messages(session.get_messages())
            self.assertEqual(len(messages), 1)
            self.assertEqual(messages[0]["role"], "user")
            self.assertEqual(messages[0]["content"], "你好")

    def test_clear(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            session = LocalSession("conv-2", Path(tmp))
            asyncio.run(session.add_items([{"role": "user", "content": [{"type": "input_text", "text": "hi"}]}]))
            asyncio.run(session.clear_session())
            self.assertEqual(asyncio.run(session.get_items()), [])


class LocalRuntimeTest(unittest.TestCase):
    def test_abort_sets_signal(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            runtime = LocalRuntime(Path(tmp))
            context = runtime.create_context("conv-3", {"message": "hi"})
            self.assertFalse(context.request.signal.is_set())

            result = context.utils.abort_active_run("conv-3")
            self.assertTrue(result.aborted)
            self.assertTrue(context.request.signal.is_set())

    def test_unknown_conversation_is_idle(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            runtime = LocalRuntime(Path(tmp))
            self.assertFalse(runtime.utils.abort_active_run("missing").aborted)


class HistoryTest(unittest.TestCase):
    def test_merges_assistant_fragments(self) -> None:
        base = {
            "role": "assistant",
            "metadata": {"run_id": "run-1"},
            "message_id": "a1",
            "created_at": 1000,
        }
        first = SimpleNamespace(**base, content={"content": [{"text": "第一部分"}]})
        second_data = {**base, "message_id": "a2"}
        second = SimpleNamespace(**second_data, content={"content": [{"text": "第二部分"}]})

        merged = to_history_messages([first, second])
        self.assertEqual(len(merged), 1)
        self.assertEqual(merged[0]["content"], "第一部分\n\n第二部分")


if __name__ == "__main__":
    unittest.main()

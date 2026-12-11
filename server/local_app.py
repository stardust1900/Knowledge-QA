"""Local FastAPI server for Knowledge-QA.

It reuses the EdgeOne Makers handlers via a duck-typed runtime context and is
only used for local development. EdgeOne deployment continues to use the
original `agents/` and `cloud-functions/` entries unchanged.
"""

from __future__ import annotations

import importlib.util
import json
import sys
import types
from pathlib import Path
from typing import Any, AsyncIterator

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse

from .history import to_history_messages
from .runtime import LocalRuntime

ROOT = Path(__file__).resolve().parent.parent
runtime = LocalRuntime()

app = FastAPI(title="Knowledge-QA Local API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _register_package(name: str, path: Path) -> None:
    package = sys.modules.get(name)
    if package is None:
        package = types.ModuleType(name)
        package.__path__ = [str(path)]  # type: ignore[attr-defined]
        sys.modules[name] = package


def _load_handler(package_suffix: str, module_path: Path):
    """Load a handler under a synthetic package to avoid the installed `agents` SDK name."""
    _register_package("local_agents", ROOT / "agents")
    _register_package(f"local_agents.{package_suffix}", module_path.parent)

    full_name = f"local_agents.{package_suffix}.index"
    spec = importlib.util.spec_from_file_location(full_name, module_path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Unable to load handler from {module_path}")

    module = importlib.util.module_from_spec(spec)
    sys.modules[full_name] = module
    spec.loader.exec_module(module)
    return module.handler


chat_handler = _load_handler("chat", ROOT / "agents" / "chat" / "index.py")
stop_handler = _load_handler("stop", ROOT / "agents" / "stop" / "index.py")
rag_stats_handler = _load_handler("rag_stats", ROOT / "agents" / "rag-stats" / "index.py")


async def _read_json(request: Request) -> dict[str, Any]:
    try:
        data = await request.json()
    except Exception:
        return {}
    return data if isinstance(data, dict) else {}


def _conversation_id(request: Request, body: dict[str, Any]) -> str:
    header_id = request.headers.get("makers-conversation-id") or ""
    return str(header_id or body.get("conversation_id") or "").strip()


@app.post("/chat")
async def chat(request: Request):
    body = await _read_json(request)
    conversation_id = _conversation_id(request, body)
    if not conversation_id:
        return JSONResponse({"error": "conversation id is required"}, status_code=400)

    signal = runtime.get_signal(conversation_id)
    signal.clear()
    context = runtime.create_context(conversation_id, body)

    async def stream() -> AsyncIterator[str]:
        try:
            async for chunk in chat_handler(context):
                if await request.is_disconnected():
                    signal.set()
                yield chunk
        except Exception as exc:
            payload = {"type": "error", "errorText": f"{type(exc).__name__}: {exc}"}
            yield f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.post("/stop")
async def stop(request: Request) -> dict[str, Any]:
    body = await _read_json(request)
    conversation_id = _conversation_id(request, body)
    if conversation_id:
        body["conversation_id"] = conversation_id
    context = runtime.create_context(conversation_id, body)
    return await stop_handler(context)


@app.post("/history")
async def history(request: Request) -> dict[str, Any]:
    body = await _read_json(request)
    conversation_id = str(body.get("conversation_id") or "").strip()
    if not conversation_id:
        return {"conversation_id": conversation_id, "messages": []}

    messages = runtime.store.get_messages(conversation_id)
    return {
        "conversation_id": conversation_id,
        "messages": to_history_messages(messages),
    }


@app.post("/rag-stats")
async def rag_stats(request: Request) -> dict[str, Any]:
    body = await _read_json(request)
    context = runtime.create_context(_conversation_id(request, body), body)
    return await rag_stats_handler(context)


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}

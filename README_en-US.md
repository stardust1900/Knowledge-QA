# RAG Agent

A retrieval-augmented chat agent on EdgeOne Makers — answers questions over a local knowledge base (PDF / Markdown / plain text / Word) with citation-backed responses, streamed over SSE. Backend uses the OpenAI Agents SDK (Python).

**Framework:** OpenAI Agents SDK · **Category:** File Processing <!-- TODO: confirm --> · **Language:** Python

[![Deploy to EdgeOne Makers](https://cdnstatic.tencentcs.com/edgeone/pages/deploy.svg)](https://edgeone.ai/makers/new?template=rag-agent&from=within&fromAgent=1&agentLang=python)

<!-- ![preview](./assets/preview.png)  TODO: confirm -->

## Overview

A working enterprise-style RAG template: drop PDF, Markdown, plain text, or Word documents into `public/prepare-rag/files/`, run one script, and the agent answers grounded questions with page-level citations. PDFs keep their original page numbers; MD/TXT/DOCX files are split into logical pages by character count. The retrieval layer is a small filesystem-backed loader — no vector DB, no extra service to operate — so the template stays readable.

- **Citation-backed answers** — every claim links back to a specific document + page via `search_document` and `fetch_pages` tools.
- **Streaming + tool visibility** — the UI surfaces `tool-input-available` / `tool-output-available` events so users see which sources the agent reads, in real time.
- **Multi-format knowledge base** — `prepare_rag_data.py` extracts PDF / MD / TXT / DOCX into `agents/_data/{docId}/pages/{n}.txt`; `_loader.py` reads them at request time, path-traversal-safe.
- **Document browser with original-file preview** — click the document count or a citation's document name to open a two-pane document library. PDFs use the browser viewer, Word files render in-app via `docx-preview`, and TXT/Markdown display as plain text.
- **Optional structure sidecar** — `filename.json` (or `filename.extension.json`) is written as `structure.json` and is never indexed as a standalone document.
- **Sticky session memory** — `context.store.openai_session(conversation_id)` keeps multi-turn context within a conversation; the stateless `/history` cloud function rehydrates the chat after a refresh.
- **Honest stop** — `/stop` calls `context.utils.abort_active_run()` to interrupt the LLM call mid-stream.

> **Preview exposure warning**: original files are served statically from `public/prepare-rag/files/` and are copied into `dist/`. Do not place sensitive documents there; use an authenticated backend stream instead when access control is required.

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `AI_GATEWAY_API_KEY` | Yes | Model gateway API key. Use your Makers Models API Key, or any OpenAI-compatible provider key. |
| `AI_GATEWAY_BASE_URL` | Yes | Gateway base URL. For Makers Models, use `https://ai-gateway.edgeone.link/v1`. |
| `AI_GATEWAY_MODEL` | No | Model ID. Defaults to `@makers/deepseek-v4-flash` (a free built-in model). |
| `VITE_RUNTIME` | No | Frontend runtime: `local` (default, via Vite proxy) or `edgeone`. |
| `VITE_API_BASE` | No | API URL prefix; empty by default, using same-origin relative paths. |
| `RAG_DOMAIN_MODE` | No | Prompt scope: `local` (local knowledge base) or `edgeone` (default, original platform restriction). |
| `ENABLE_TRACE` | No | Boolean, default `false`; set to `true`/`1`/`yes`/`on` to enable OpenAI trace export. |
| `OPENAI_API_KEY` | No | OpenAI API key used only for trace export; required when `ENABLE_TRACE=true`, separate from `AI_GATEWAY_API_KEY`. |

This template follows the OpenAI-compatible standard — point these at Makers Models or any compatible provider.

### How to get `AI_GATEWAY_API_KEY`

1. Open the [Makers Console](https://edgeone.ai/makers/new?s_url=https://console.tencentcloud.com/edgeone/makers).
2. Sign in and enable Makers.
3. Go to **Makers → Models → API Key** and create a key.
4. Copy it into `AI_GATEWAY_API_KEY`.

The built-in `@makers/deepseek-v4-flash` model is free with a usage cap and is suitable for prototyping. For production, bind your own paid provider (BYOK).

## Local Development and Deployment

### Local full-stack mode (default)

Prerequisites: Node.js ≥ 18 and Python ≥ 3.10. The EdgeOne CLI or account is not required.

```bash
npm install
python -m pip install -r server/requirements.txt
python -m pip install -r public/prepare-rag/requirements.txt
cp .env.example .env       # then fill in AI_GATEWAY_API_KEY / AI_GATEWAY_BASE_URL

# Drop PDF / MD / TXT / DOCX files into public/prepare-rag/files/, then build the knowledge base
npm run prepare-rag

npm run dev
```

Open `http://localhost:5173`. This starts the local FastAPI server (`127.0.0.1:8000`) together with Vite, and proxies API requests locally. Sessions are persisted under `.local/sessions/`.

### EdgeOne Makers mode

```bash
npm run dev:edgeone
```

This mode requires the global EdgeOne CLI (`npm i -g edgeone`) and uses the runtime-injected context. For deployment, keep `edgeone.json` unchanged, run `npm run build`, and deploy `dist/` to EdgeOne Makers. `agents/` and `cloud-functions/` need no changes.

Local mode defaults to `RAG_DOMAIN_MODE=local` so questions about the local knowledge base are allowed. EdgeOne deployments can omit it and keep the original domain restriction.

## Project Structure

```text
rag-agent/
├── agents/                          # Stateful EdgeOne Makers Agent Functions (Python)
│   ├── chat/index.py               # POST /chat — streaming RAG chat
│   ├── chat/_stream.py             # SSE streaming utilities (private)
│   ├── stop/index.py               # POST /stop — abort active agent run
│   ├── rag-stats/index.py          # POST /rag-stats — knowledge base stats
│   ├── _agent.py                   # RAG Agent definition (private)
│   ├── _tools.py                   # search_document, fetch_pages tools (private)
│   ├── _loader.py                  # Filesystem knowledge base reader (private)
│   ├── _model.py                   # LLM configuration (private)
│   ├── _data/                      # Generated knowledge base (gitignored)
│   └── requirements.txt            # Python agent dependencies
├── cloud-functions/                 # Stateless EdgeOne Makers Python cloud functions
│   ├── history/index.py            # POST /history — load conversation messages
│   └── _logger.py                  # Logger utility
├── public/prepare-rag/              # Multi-format → structured text pipeline
│   ├── prepare_rag_data.py
│   ├── requirements.txt            # pypdf + python-docx
│   └── files/                      # Drop PDF / MD / TXT / DOCX sources here
├── server/                          # Local FastAPI adapter (local development only)
│   ├── local_app.py                 # Routes and SSE streaming
│   ├── runtime.py                   # Local runtime compatible with EdgeOne context
│   ├── session.py                   # File-backed SDK session
│   ├── history.py                   # History message transformation
│   └── requirements.txt
├── scripts/                         # Cross-platform dev and prepare-rag scripts
├── tests/                           # Minimal local runtime tests
├── src/                             # React + Vite frontend
│   ├── App.tsx                     # Root component
│   ├── api.ts                      # SSE stream client
│   └── components/
│       ├── RagChat.tsx             # Chat UI with streaming + tool visibility
│       ├── CitationCard.tsx        # Source citation display
│       ├── DocumentBrowser.tsx     # Two-pane document list + original-file preview
│       └── KnowledgeBaseSummary.tsx
├── package.json
├── edgeone.json                     # framework=openai-agents-sdk, agents.timeout=300, sandbox.timeout=300
└── vite.config.ts
```

> Files prefixed with `_` are private modules — not exposed as public routes.

## How It Works

`agents/` runs in **conversation mode**: requests carrying the same `makers-conversation-id` HTTP header are sticky-routed to the same agent instance, sharing the same in-memory state and the same EdgeOne sandbox. That stickiness is what lets `/chat` (the SSE stream) and `/stop` (the abort) reach the same running task. `/stop` deliberately receives the conversation id in the request body — never in the header — so the cancel signal doesn't collide with the live SSE stream.

End-to-end:

1. **Build the knowledge base (offline)** — `prepare_rag_data.py` reads PDF / MD / TXT / DOCX from `public/prepare-rag/files/` and writes `agents/_data/{docId}/meta.json` + `pages/{n}.txt` (plus an optional `structure.json` page-tree). `agents/_data/index.json` is the document manifest, and `meta.type` records the real source format.
2. **Request entry** — `POST /chat` (handled by `agents/chat/index.py`) pulls history via `context.store.openai_session(conversation_id)` and starts an OpenAI Agents SDK run for the `_agent.py` agent definition.
3. **LLM ↔ tools loop** — the agent has access to two tools defined in `_tools.py`:
   - `search_document(query)` — retrieves candidate pages from the local knowledge base
   - `fetch_pages(doc_id, pages)` — reads exact page text for citation
   The agent runs up to 6 turns; `_loader.py` enforces path-traversal-safe filesystem reads under `Path(__file__).parent / "_data"`.
4. **Streaming** — the handler emits SSE events `start`, `text-start`, `text-delta`, `text-end`, `tool-input-available`, `tool-output-available`, `finish`, `error`. The UI's `sendMessageStream` client turns those into chat bubbles + citation cards.
5. **Stats / history / stop** — `POST /rag-stats` (in `agents/`) returns knowledge-base metadata; `POST /history` (in `cloud-functions/`) reads `context.agent.store.get_messages()` to rehydrate after a refresh; `POST /stop` cancels the live run.

Sandbox credentials are injected by the runtime — no local sandbox config is needed. Per `edgeone.json`, both the agent and its sandbox have a 300-second timeout (`agents.timeout`, `agents.sandbox.timeout`).

The bundled sample knowledge base includes:

- **对话存储.pdf** — conversation storage, `context.store`, SSE streaming.
- **概览.pdf** — RAG patterns, retrieval strategies, citations, evaluation.

## Resources

- [EdgeOne Makers Agents — Documentation](https://pages.edgeone.ai/document/agents)
- [EdgeOne Makers — Quick Start](https://pages.edgeone.ai/document/agents-quick-start)
- [Makers Models](https://pages.edgeone.ai/document/models)

## License

MIT.

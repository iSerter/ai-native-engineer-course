# Capstone Specification — Meridian Agent Service (`python-agents`)

**Meridian Agent Service** is an asynchronous multi-agent research, data-analysis, and document-operations backend API built incrementally across all 12 modules.

---

## Architectural Stack

- **Runtime & API:** Python 3.12+, `uv`, FastAPI, Pydantic v2, SSE streaming
- **Storage & Retrieval:** PostgreSQL + `pgvector` (`psycopg` / SQLAlchemy), full-text BM25 + vector hybrid search, checkpoint persistence
- **Agent Orchestration & Sandboxing:** Provider-agnostic async adapter, LangGraph / PydanticAI / Google ADK, Official MCP Python SDK, ephemeral container sandbox for untrusted code execution
- **QA & Telemetry:** `pytest` two-tier eval suite, OpenTelemetry GenAI tracing, Langfuse / self-hosted OTel collector

---

## Progressive 12-Milestone Evolution

| Module | Milestone Added to *Meridian Agent Service* |
| :---: | :--- |
| **01** | Clean `uv` + FastAPI project separating deterministic business logic from probabilistic LLM calls |
| **02** | Async model router switching between local Ollama and cloud frontier models with token-window guards |
| **03** | Versioned prompt registry + Pydantic v2 extraction contracts with custom validators and retry loops |
| **04** | Dependency-injected async tool registry supporting concurrent execution, idempotency keys, and dry-run mode |
| **05** | Stateless HTTP MCP server exposing Meridian capabilities + OAuth 2.1 client consuming external MCP tools |
| **06** | Hybrid BM25 + `pgvector` retrieval with metadata filtering, cross-encoder reranking, and context compression |
| **07** | Typed multi-agent `research -> critique -> refine` graph with parallel fan-out and strict step budgets |
| **08** | Postgres checkpointing, async background worker pool, and HITL approval webhook/API interrupts |
| **09** | Ephemeral sandboxed Python code-execution tool (CPU/RAM/network limits), safe artifact exchange, and SSE event streams |
| **10** | Golden dataset + `pytest` deterministic & LLM-judge eval suite enforced as a CI merge gate |
| **11** | OpenTelemetry GenAI instrumentation, semantic caching, jittered `429` retries, and per-tenant token caps |
| **12** | Caller RBAC enforced in tool code, indirect prompt-injection barriers, PII scrubbing, and containerized production release |

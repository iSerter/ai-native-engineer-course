# AI-Native Backend & Agent Engineer (Python)

> **Course ID:** `python-agents` · **Modules:** 12 · **Lessons:** 60 (34 shared core + 26 Python labs) · **Status:** Planned

Designed for Python backend, data, and ML-adjacent engineers ready to graduate from fragile notebooks and prompt scripts to **typed, durable, sandboxed, and CI-evaluated multi-agent services**.

---

## Target Audience & Core Thesis

- **Audience:** Python engineers familiar with FastAPI, async I/O, and PostgreSQL who want to architect production agent APIs, document/data pipelines, and autonomous workers.
- **Core Thesis:** Pair Python's unmatched AI ecosystem (Pydantic v2, PydanticAI, LangGraph, Google ADK, FastMCP) with rigorous backend engineering—strict schemas, isolated code sandboxes, durable state, and `pytest` regression evals.
- **Zero-Cost Path:** Complete Modules 01–08 locally with **Ollama / LM Studio** or free-tier APIs before scaling to frontier models.

---

## 12-Module Roadmap

| # | Module Title | Skill Layer | Capstone Deliverable (*Meridian Agent Service*) |
| :---: | :--- | :--- | :--- |
| **01** | The AI-Native Architecture Mindset | Probabilistic vs. deterministic design | Refactor notebook prototype into hybrid FastAPI service envelopes |
| **02** | Model Routing & Provider-Agnostic APIs | Inference economics & local/cloud parity | Async Python gateway switching cleanly between Ollama and cloud APIs |
| **03** | Structured Outputs & Prompt Engineering as Code | Contracts, schemas & validation | Pydantic v2 extraction pipeline with semantic validators & repair loops |
| **04** | Tool Calling & Function Execution | Action layers & sandboxing | Async typed tool registry with dependency injection & dry-run guards |
| **05** | Model Context Protocol (MCP) & Agent Interop | Standards & ecosystem integration | Stateless HTTP MCP server (Python SDK) + OAuth 2.1 client discovery |
| **06** | Context Engineering & Modern RAG | Retrieval, embeddings & memory | Hybrid BM25 + `pgvector` search with cross-encoder reranking & compression |
| **07** | Stateful Workflows & Multi-Agent Orchestration | Graphs, loops & routing | Cyclic multi-agent graph with typed Pydantic state & parallel fan-out |
| **08** | Durable Execution & Human-in-the-Loop (HITL) | Reliability & persistence | Postgres checkpointing, approval API interrupts & async worker queue |
| **09** | **Sandboxed Code Execution & Async Agent Workers** | Execution isolation & backend streaming | Ephemeral container sandbox with resource caps, artifacts & FastAPI SSE |
| **10** | Evals, Datasets & Regression Testing | Quality assurance | `pytest` eval suite combining trajectory checks & calibrated LLM judges |
| **11** | Observability, Tracing & Cost Control | Ops, telemetry & FinOps | OpenTelemetry GenAI spans, semantic cache, `429` backoff & spend caps |
| **12** | Security, Guardrails & Production Deployment | Safety & shipping | Caller RBAC tool guards, indirect injection barriers & container deploy |

See [course.yaml](./course.yaml) for the complete 60-lesson manifest and [capstone.md](./capstone.md) for the evolving *Meridian Agent Service* specification.

---

## Recommended Agent SDK Kits

- [`kits/py-pydantic-ai`](../../docs/curriculum/agent-kits-catalog.md) — Type-safe DI, validated outputs & `TestModel` testing (Mods 03, 04, 10)
- [`kits/py-langgraph`](../../docs/curriculum/agent-kits-catalog.md) — Cyclic graphs, persistence & HITL interrupts (Mods 07, 08)
- [`kits/py-google-adk`](../../docs/curriculum/agent-kits-catalog.md) — Multi-agent hierarchies, MCP toolsets & trajectory evals (Mods 05, 07, 10)
- [`kits/py-openai-claude-agents`](../../docs/curriculum/agent-kits-catalog.md) — Official OpenAI & Claude Agent SDKs (Mods 04, 07, 12)
- [`kits/py-framework-showdown`](../../docs/curriculum/agent-kits-catalog.md) — Same production task built 4 ways (Raw vs. PydanticAI vs. LangGraph vs. CrewAI)

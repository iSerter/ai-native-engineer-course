# AI-Native Full-Stack Engineer (TypeScript)

> **Course ID:** `typescript-fullstack` · **Modules:** 12 · **Lessons:** 60 (34 shared core + 26 TS labs/UI) · **Status:** Planned

Grounded directly in [docs/ideas/course-proposal-for-full-stack-typescript-developers.md](../../docs/ideas/course-proposal-for-full-stack-typescript-developers.md), this course moves full-stack TypeScript engineers from calling an LLM API to shipping reliable, observable, cost-controlled, and well-designed AI-native web products.

---

## Target Audience & Core Thesis

- **Audience:** Full-stack developers (TypeScript / Node.js / Next.js) comfortable building CRUD apps, APIs, and databases who want to ship production AI features and agentic workflows.
- **Core Thesis:** Probabilistic components (LLMs) must be wrapped in deterministic software engineering—typed Zod contracts, bounded state machines, hybrid retrieval, automated evals, and durable infrastructure.
- **Zero-Cost Path:** Complete Modules 01–08 locally with **Ollama / LM Studio** or free-tier APIs (Google AI Studio / OpenRouter `:free`) with zero paywalls.
- **Indie / Solo Builder Bonus:** Optional self-hosted VPS Docker stack for local embeddings + OpenTelemetry/Langfuse observability (paired with `kits/cross-otel-genai-stack`).

---

## 12-Module Roadmap

| # | Module Title | Skill Layer | Capstone Deliverable (*Atlas Workspace*) |
| :---: | :--- | :--- | :--- |
| **01** | The AI-Native Architecture Mindset | Probabilistic vs. deterministic design | Refactor chat-only spec into hybrid rule + LLM boundaries |
| **02** | Model Routing & Provider-Agnostic APIs | Inference economics & local/cloud parity | Unified TS client switching cleanly between Ollama and cloud APIs |
| **03** | Structured Outputs & Prompt Engineering as Code | Contracts, schemas & validation | Zod-validated extraction pipeline with self-healing retry loop |
| **04** | Tool Calling & Function Execution | Action layers & sandboxing | Typed read/write tool registry with idempotency & dry-run mode |
| **05** | Model Context Protocol (MCP) & Agent Interop | Standards & ecosystem integration | Stateless HTTP MCP server + OAuth 2.1 client connection |
| **06** | Context Engineering & Modern RAG | Retrieval, embeddings & memory | Hybrid BM25 + `pgvector` search with reranking & token budgeting |
| **07** | Stateful Workflows & Agent Orchestration | Graphs, loops & routing | Bounded cyclic `generate -> critique -> refine` workflow (LangGraph.js / Mastra) |
| **08** | Durable Execution & Human-in-the-Loop (HITL) | Reliability & persistence | Postgres checkpointing, async job queue & approval interrupts |
| **09** | AI-Native Product UX & Streaming Interfaces | Frontend ergonomics & trust | Streaming React/Next.js UI with tool states, citations & GenUI approvals |
| **10** | Evals, Datasets & Regression Testing | Quality assurance | CI-ready eval suite (deterministic assertions + LLM-as-a-judge) |
| **11** | Observability, Tracing & Cost Control | Ops, telemetry & FinOps | OpenTelemetry GenAI tracing, token caps, caching & `429` backoff |
| **12** | Security, Guardrails & Production Deployment | Safety & shipping | Code-level tool RBAC, injection defenses, PII redaction & prod deploy |

See [course.yaml](./course.yaml) for the complete 60-lesson manifest and [capstone.md](./capstone.md) for the evolving *Atlas Workspace* specification.

---

## Recommended Agent SDK Kits

- [`kits/ts-vercel-ai-sdk`](../../docs/curriculum/agent-kits-catalog.md) — Provider abstraction, tool loops & Generative UI (Mods 02, 04, 09)
- [`kits/ts-mastra`](../../docs/curriculum/agent-kits-catalog.md) — TypeScript-native workflows, suspend/resume & evals (Mods 07, 08, 10)
- [`kits/ts-langgraph`](../../docs/curriculum/agent-kits-catalog.md) — Explicit state graphs & Postgres checkpointers (Mods 07, 08)
- [`kits/ts-openai-claude-agents`](../../docs/curriculum/agent-kits-catalog.md) — Minimal official TS agent SDKs (Mods 04, 07)
- [`kits/cross-mcp-deep-dive`](../../docs/curriculum/agent-kits-catalog.md) — Stateless HTTP MCP & OAuth 2.1 (Mod 05)

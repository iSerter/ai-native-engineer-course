# Capstone Specification — Atlas Workspace (`typescript-fullstack`)

**Atlas Workspace** is a full-stack autonomous research & workflow web application that evolves continuously across all 12 modules. Learners start with a single deterministic request envelope and graduate with a deployed, evaluated, streaming multi-agent product.

---

## Architectural Stack

- **Frontend:** Next.js / React with streaming UI, inline citations, and Generative UI approval cards
- **Backend / Runtime:** TypeScript 5+, Node.js 22+, Zod validation, Drizzle ORM
- **Storage & Retrieval:** PostgreSQL + `pgvector` (full-text BM25 + vector hybrid search + workflow checkpoints)
- **AI & Orchestration:** Provider-agnostic adapter (Ollama + cloud), LangGraph.js / Mastra, Official MCP TS SDK
- **Observability & QA:** OpenTelemetry GenAI spans, Langfuse / self-hosted OTel collector, CI eval harness

---

## Progressive 12-Milestone Evolution

| Module | Milestone Added to *Atlas Workspace* |
| :---: | :--- |
| **01** | Request lifecycle skeleton separating deterministic auth/rules from probabilistic synthesis |
| **02** | Unified model router switching between local Ollama (classification/formatting) and cloud frontier models |
| **03** | Versioned prompt templates + Zod-validated research brief extraction with bounded self-healing retries |
| **04** | Atomic read/write tools (search documents, read them, draft tasks) with idempotency keys and dry-run mode |
| **05** | Stateless HTTP MCP server exposing workspace resources + OAuth-authenticated external MCP tool consumption |
| **06** | Hybrid BM25 + `pgvector` search in PostgreSQL with RRF fusion and team filters, reranking with a fallback, and a token limit for the documents |
| **07** | Parallel research fan-out/fan-in + bounded `generate -> critique -> refine` workflow with typed shared state |
| **08** | Postgres checkpointing, async background worker queue, and HITL pause/resume before outbound email/write actions |
| **09** | Streaming React UI rendering live tool progress, partial structured objects, inline citations, undo/edit, and approval diffs |
| **10** | Golden dataset + deterministic & LLM-judge eval suite wired into GitHub Actions PR checks |
| **11** | OpenTelemetry GenAI tracing, per-user token budgets, a cache for repeated questions, and jittered `429` backoff |
| **12** | Prompt/indirect injection barriers, code-enforced tool RBAC, PII log redaction, and zero-downtime deployment |

# AI-Native Systems & Infrastructure Engineer (Go)

> **Course ID:** `go-systems` · **Modules:** 12 · **Lessons:** 60 (34 shared core + 26 Go labs) · **Status:** Planned

Built for Go backend, platform, and distributed-systems engineers who want to own the **infrastructure layer of AI**: low-latency multi-tenant LLM gateways, single-binary MCP servers, concurrent tool runtimes, and durable agent orchestration.

---

## Target Audience & Core Thesis

- **Audience:** Go engineers comfortable with `net/http`, `context.Context`, goroutines, and PostgreSQL who want to architect production AI platforms without giving up static typing, predictable memory, or operational clarity.
- **Core Thesis:** Go shines wherever reliability, concurrency, and efficiency matter—building deterministic wrappers, bounded state machines, high-throughput streaming gateways, and zero-trust policy planes around probabilistic models.
- **Zero-Cost Path:** Complete Modules 01–08 locally with **Ollama / LM Studio** or free-tier APIs with zero vendor lock-in.

---

## 12-Module Roadmap

| # | Module Title | Skill Layer | Capstone Deliverable (*Sentinel AI Platform*) |
| :---: | :--- | :--- | :--- |
| **01** | The AI-Native Architecture Mindset | Probabilistic vs. deterministic design | Hybrid deterministic boundaries & `context.Context` latency/token budgets |
| **02** | Model Routing & Provider-Agnostic APIs | Inference economics & local/cloud parity | Minimal `ModelClient` interface unifying Ollama & official cloud Go SDKs |
| **03** | Structured Outputs & Prompt Engineering as Code | Contracts, schemas & validation | `go:embed` prompts + generic struct JSON Schema decoder & repair loop |
| **04** | Tool Calling & Function Execution | Action layers & sandboxing | Concurrent `errgroup` tool executor with timeouts, idempotency & dry runs |
| **05** | Model Context Protocol (MCP) & Agent Interop | Standards & ecosystem integration | Single-binary stateless HTTP MCP server + OAuth 2.1 Go client |
| **06** | Context Engineering & Modern RAG | Retrieval, embeddings & memory | Concurrent `pgx` + `pgvector` + BM25 hybrid retrieval & context pruner |
| **07** | Stateful Workflows & Concurrent Orchestration | Graphs, loops & routing | Bounded cyclic Go FSM + fan-out/fan-in (compared with Google ADK / Eino) |
| **08** | Durable Execution & Human-in-the-Loop (HITL) | Reliability & persistence | Transactional Postgres checkpoints + Temporal workflow approval signals |
| **09** | **High-Throughput AI Gateways, Streaming & Load Shedding** | Systems networking & resilience | Zero-leak SSE/gRPC streaming, provider circuit breakers & token-bucket limits |
| **10** | Evals, Datasets & Regression Testing | Quality assurance | Parallel table-driven `go test` eval runner + calibrated LLM judges |
| **11** | Observability, Tracing & Cost Control | Ops, telemetry & FinOps | OpenTelemetry GenAI middleware, semantic cache, `429` backoff & quotas |
| **12** | Security, Guardrails & Production Deployment | Safety & shipping | Zero-trust RBAC policy middleware, `slog` PII scrubber & distroless deploy |

See [course.yaml](./course.yaml) for the complete 60-lesson manifest and [capstone.md](./capstone.md) for the evolving *Sentinel AI Platform* specification.

---

## Recommended Agent SDK Kits

- [`kits/go-official-sdks`](../../docs/curriculum/agent-kits-catalog.md) — Clean adapter over official OpenAI, Anthropic & Google GenAI Go SDKs (Mods 02, 03)
- [`kits/go-google-adk`](../../docs/curriculum/agent-kits-catalog.md) — Multi-agent workflows and session services in Google ADK for Go (Mods 07, 08)
- [`kits/go-genkit-and-eino`](../../docs/curriculum/agent-kits-catalog.md) — Comparing Firebase Genkit (Go) & CloudWeGo Eino (Mods 04, 07)
- [`kits/cross-temporal-ai-agents`](../../docs/curriculum/agent-kits-catalog.md) — Durable agent execution with Temporal Go SDK (Mod 08)
- [`kits/cross-mcp-deep-dive`](../../docs/curriculum/agent-kits-catalog.md) — Stateless HTTP MCP & OAuth 2.1 (Mod 05)

# Capstone Specification — Sentinel AI Platform (`go-systems`)

**Sentinel AI Platform** is a production-grade, multi-tenant Go AI gateway and durable agent runner constructed incrementally across all 12 modules.

---

## Architectural Stack

- **Core Runtime:** Go 1.24+, `net/http`, structured concurrency (`errgroup`), `slog`, SSE & gRPC streaming
- **Storage & Retrieval:** PostgreSQL + `pgvector` via `pgx`, BM25 + vector hybrid search, transactional checkpoint store
- **AI & Orchestration:** Provider-agnostic `ModelClient` (Ollama + official Go SDKs), bounded Go FSM / Google ADK / Eino, Official MCP Go SDK, Temporal Go SDK
- **Observability & Security:** OpenTelemetry Go GenAI middleware, token-bucket rate limiting, provider circuit breakers, code-level RBAC policy engine, distroless container build

---

## Progressive 12-Milestone Evolution

| Module | Milestone Added to *Sentinel AI Platform* |
| :---: | :--- |
| **01** | Clean Go service layout with explicit `context.Context` deadlines separating deterministic rails from LLM calls |
| **02** | Minimal `ModelClient` interface routing traffic across local Ollama and cloud providers with context accounting |
| **03** | `go:embed` versioned prompt assets + generic typed JSON Schema decoding with bounded repair loops |
| **04** | Concurrent `errgroup` tool executor enforcing per-tool timeouts, idempotency keys, and dry-run separation |
| **05** | Single-binary stateless HTTP MCP server + OAuth 2.1 middleware and capability-cached MCP client |
| **06** | Hybrid `tsvector` + `pgvector` retrieval via `pgx` with RRF fusion, concurrent reranking, and token budgeting |
| **07** | Typed bounded cyclic state machine + parallel fan-out/fan-in pipeline (contrasted with Google ADK / Eino) |
| **08** | Transactional Postgres checkpoint store + Temporal workflow approval signals surviving worker restarts |
| **09** | Multi-tenant SSE & gRPC token streaming with zero-leak client cancellation, circuit breakers, and load shedding |
| **10** | Parallel table-driven `go test` eval harness running deterministic assertions and LLM judges in CI |
| **11** | OpenTelemetry GenAI spans/metrics middleware, semantic cache, jittered `429` retries, and tenant spend quotas |
| **12** | Zero-trust RBAC policy engine outside the prompt, `slog` PII redaction, and distroless canary rollout |

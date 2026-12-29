# Task 5: Go lessons

**Status:** Not started. Needs the [core lessons](./02-core-lessons.md) and the lab decisions from [TypeScript](./03-typescript-lessons.md).

## Goal

Tutorials, slides and working labs for the 26 lessons specific to this course: 25 labs and 1 concept lesson. Together the labs build [Sentinel AI Platform](../courses/go-systems/capstone.md), one milestone per module.

## Notes

- **Write it as Go.** Standard library first, small interfaces, `context.Context` throughout, table-driven tests, and `-race` in CI.
- **Module 8 uses Temporal as well as Postgres.** Give learners a one-command local setup.
- **Module 9 makes performance claims.** Include the load test that backs them, so learners can repeat it.

## Modules

The number is the lesson count. The text is what the learner has at the end.

- [ ] `go/01-hybrid-architecture-lab` (2): Refactor an unconstrained LLM proxy into a typed, context-bounded hybrid Go service.
- [ ] `go/02-multi-provider-client` (2): Provider-agnostic Go model router switching cleanly between local Ollama and cloud providers.
- [ ] `go/03-typed-json-schema-validators` (2): Generic Go structured-output decoder with strict JSON Schema validation and bounded repair retries.
- [ ] `go/04-concurrent-tool-executor` (2): Concurrent Go tool dispatcher with strict argument validation, timeouts, and idempotent write guards.
- [ ] `go/05-high-perf-mcp-server-go` (2): Single-binary stateless HTTP MCP server and OAuth 2.1 Go MCP client with capability caching.
- [ ] `go/06-pgx-pgvector-retrieval-go` (2): Concurrent pgx + pgvector hybrid search service with RRF fusion, reranking, and context pruner.
- [ ] `go/07-bounded-fsm-goroutines-go` (2): Bounded cyclic generate -> critique -> refine Go workflow engine with typed state and errgroup parallelism.
- [ ] `go/08-temporal-postgres-workflows-go` (2): Durable Go workflow runner with Postgres/Temporal checkpointing and approval signal resume.
- [ ] `go/09-ai-gateway-streaming-sse-grpc` (4): Multi-tenant Go AI gateway with SSE/gRPC streaming, provider circuit breakers, and token-bucket load shedding.
- [ ] `go/10-go-test-eval-runner-go` (2): Parallel `go test` eval harness with golden datasets, judge rubrics, and CI pass-rate enforcement.
- [ ] `go/11-otel-collector-rate-limits-go` (2): OpenTelemetry + metrics instrumented Sentinel AI Platform with Redis/Postgres semantic caching and cost caps.
- [ ] `go/12-policy-engine-prod-hardening-go` (2): Production-hardened distroless Sentinel AI Platform with RBAC policy middleware and canary rollout config.

## Done when

- Every lesson meets the checklist in [the task list](./README.md).
- Someone can start at module 1 with a clean machine and finish with a running Sentinel AI Platform, using only the published material.

# Task 3: TypeScript lessons

**Status:** In progress. Modules 1 to 11 are in review. Needs the [pilot module](./01-pilot-module.md). Each module also needs its [core lessons](./02-core-lessons.md) first.

## Goal

Tutorials, slides and working labs for the 26 lessons specific to this course: 25 labs and 1 concept lesson. Together the labs build [Atlas Workspace](../courses/typescript-fullstack/capstone.md), one milestone per module.

## Decided before the first lab

- [x] **Where the project code lives.** Each lab's `solution/` is a complete, runnable snapshot of Atlas Workspace, and the next lab's `starter/` begins from it. Learners can then join at any lab. The cost is repeated code, so `pnpm labs:check` checks that a starter matches the previous solution.
- [x] **How labs are tested.** Every solution has tests that run in CI against saved model replies, so they are free and repeatable. Trying each lab with a real local model is still open, and needed before publishing.
- [x] **Which framework module 7 teaches.** LangGraph.js. Mastra has its own [kit](./08-agent-kits.md).

The [workflow guide](../docs/architecture/authoring-and-production-workflow.md) has the details. Python and Go follow them.

## Modules

The number is the lesson count. The text is what the learner has at the end.

- [x] `ts/01-hybrid-architecture-lab` (2): Refactor a chat-only spec into a hybrid rule + LLM architecture for Atlas Workspace.
- [x] `ts/02-provider-agnostic-router` (2): Unified TypeScript LLM client switching cleanly between Ollama and cloud providers with tiered routing.
- [x] `ts/03-zod-contracts-and-retries` (2): Zod-validated extraction pipeline with automatic retry-on-parse-failure.
- [x] `ts/04-safe-tool-registry-ts` (2): Validated read/write TypeScript tool registry with strict argument checks and dry-run separation.
- [x] `ts/05-stateless-mcp-server-ts` (2): Stateless TypeScript MCP server exposing Atlas Workspace tools and resources with scoped OAuth auth.
- [x] `ts/06-hybrid-rag-pgvector-ts` (2): Hybrid search (full-text + pgvector) pipeline with reranking and context pruning in PostgreSQL.
- [x] `ts/07-graphs-and-workflows-ts` (2): Cyclic generate -> critique -> refine research workflow with explicit max-iteration caps.
- [x] `ts/08-checkpoints-queues-hitl-ts` (2): Checkpointed workflow with approval interrupts and background queue execution that survives restarts.
- [x] `ts/09-ai-native-ux-streaming-ui` (4): Streaming Next.js/React interface with tool status indicators, inline citations, and approval diff cards.
- [x] `ts/10-ci-eval-harness-ts` (2): CI-ready TypeScript eval suite combining deterministic assertions and LLM-as-a-judge rubrics.
- [x] `ts/11-otel-tracing-and-budgets-ts` (2): OpenTelemetry-instrumented Atlas Workspace with token budgets, a cache for repeated questions, and self-hosted Docker telemetry option.
- [ ] `ts/12-rbac-guardrails-deploy-ts` (2): Production-hardened Atlas Workspace with code-level RBAC, PII log redaction, and deployment checklist.

## Done when

- Every lesson meets the checklist in [the task list](./README.md).
- Someone can start at module 1 with a clean machine and finish with a running Atlas Workspace, using only the published material.

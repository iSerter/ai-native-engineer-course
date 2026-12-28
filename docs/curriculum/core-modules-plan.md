# Shared Core Modules Blueprint (`modules/core/`)

The **34 conceptual lessons** below are completely language-agnostic. Each lesson is authored **once** (1 Markdown tutorial, 1 HTML/CSS slideshow, 1 HyperFrames 1–5 min motion graphics explainer video) and composed into all three learning paths (`typescript-fullstack`, `python-agents`, and `go-systems`).

> **Total Shared Core Inventory:** 11 Modules · 34 Lessons · ~118 minutes of reusable explainer video

---

### `core/01-ai-native-mindset` — The AI-Native Architecture Mindset
*Why AI apps fail when treated like standard CRUD—and when **not** to use an LLM.*

| Lesson Slug | Title | Target | HyperFrames Visual Spine |
| :--- | :--- | :---: | :--- |
| `01-probabilistic-vs-deterministic` | Probabilistic vs. Deterministic Design | 3m (180s) | Split pipeline contrasting rigid SQL/regex rails with probabilistic LLM islands |
| `02-latency-token-reliability-budgets` | Latency, Token & Reliability Budgets | 3m (180s) | Compounding failure-rate animation (`0.95^10 = 0.60`) + latency budget bar |
| `03-anatomy-of-an-ai-request` | Anatomy of an AI Request Lifecycle | 3m (180s) | One growing 6-stage diagram: Input → Context → Model → Validation → Action → State |

---

### `core/02-model-routing-economics` — Model Routing & Inference Economics
*Avoiding vendor lock-in while optimizing latency, cost, and quality.*

| Lesson Slug | Title | Target | HyperFrames Visual Spine |
| :--- | :--- | :---: | :--- |
| `01-provider-agnostic-interfaces` | Provider-Agnostic APIs & Local/Cloud Parity | 3m (180s) | Unified adapter swapping seamlessly between local Ollama and cloud APIs |
| `02-tiered-model-routing` | Tiered Model Routing (Small vs. Frontier) | 4m (240s) | Traffic router splitting cheap classification vs. frontier reasoning with cost counter |
| `03-context-windows-and-prompt-caching` | Context Windows, Truncation & Prompt Caching | 3m (180s) | Sliding window buffer showing silent local truncation vs. cached prefix hit |

---

### `core/03-structured-outputs-prompts` — Structured Outputs & Prompts as Code
*Turning free-form text generation into typed, verifiable software contracts.*

| Lesson Slug | Title | Target | HyperFrames Visual Spine |
| :--- | :--- | :---: | :--- |
| `01-prompts-as-versioned-code` | Treating Prompts as Versioned Code Assets | 3m (180s) | Separation of system instructions, templates, and untrusted user data slots |
| `02-schema-contracts-and-constrained-decoding` | JSON Schemas & Constrained Decoding | 4m (240s) | Token-level mask filtering invalid tokens into a guaranteed typed JSON payload |
| `03-schema-drift-and-repair-loops` | Handling Schema Drift & Self-Healing Validation | 3m (180s) | Bounded `parse -> error feedback -> retry (max 2)` repair loop |

---

### `core/04-tool-calling-execution` — Tool Calling & Function Execution
*Moving safely from text generation to real-world actions.*

| Lesson Slug | Title | Target | HyperFrames Visual Spine |
| :--- | :--- | :---: | :--- |
| `01-designing-atomic-tool-contracts` | Designing Clean, Atomic Tool Interfaces | 3m (180s) | Side-by-side bloated tool vs. crisp atomic tool reducing hallucinated arguments |
| `02-parallel-tools-and-idempotency` | Parallel Tool Execution & Idempotency | 4m (240s) | Fan-out tool execution with idempotency keys preventing duplicate side effects |
| `03-recoverable-errors-and-dry-runs` | Recoverable Tool Errors & Read/Write Separation | 3m (180s) | Structured error message returned to LLM vs. crashing stack trace; dry-run gate |

---

### `core/05-mcp-interop` — Model Context Protocol (MCP) & Agent Interop
*Connecting apps cleanly to external tools and exposing products to other agents.*

| Lesson Slug | Title | Target | HyperFrames Visual Spine |
| :--- | :--- | :---: | :--- |
| `01-mcp-primitives-tools-resources-prompts` | MCP Primitives: Tools, Resources & Prompts | 4m (240s) | N×M bespoke integrations collapsing into N+M standardized MCP bus |
| `02-stateless-http-mcp-architecture` | Stateless HTTP-Native MCP & Capability Discovery | 4m (240s) | Client discovery handshake, caching, and graceful degradation without sticky sessions |
| `03-mcp-auth-oauth-and-scoped-permissions` | Hardening MCP Auth: OAuth 2.1 & Scoped Tokens | 3m (180s) | Replacing pasted static API keys with short-lived scoped OAuth tokens |

---

### `core/06-context-engineering-rag` — Context Engineering & Modern RAG
*Giving models the exact right information—no more, no less.*

| Lesson Slug | Title | Target | HyperFrames Visual Spine |
| :--- | :--- | :---: | :--- |
| `01-why-naive-rag-fails` | Why Naive Chunking + Vector Search Fails | 3m (180s) | Worked example where semantic search misses an exact error code / SKU |
| `02-hybrid-retrieval-bm25-and-vectors` | Hybrid Retrieval: BM25 + Vectors + RRF | 4m (240s) | Dual ranking lanes merging via Reciprocal Rank Fusion into top-K hits |
| `03-metadata-filtering-and-reranking` | Metadata Filtering & Cross-Encoder Reranking | 4m (240s) | Funnel narrowing 100k docs → 50 filtered → 20 hybrid → 5 reranked chunks |
| `04-context-budgeting-and-memory-pruning` | Context Budgeting, Deduplication & Tool Pruning | 3m (180s) | Token meter pruning bloated tool JSON and compacting old turns |

---

### `core/07-stateful-agent-orchestration` — Stateful Workflows & Agent Orchestration
*Building multi-step systems without infinite loops.*

| Lesson Slug | Title | Target | HyperFrames Visual Spine |
| :--- | :--- | :---: | :--- |
| `01-choosing-the-right-abstraction` | The Agency Ladder: Call → Chain → Router → Graph | 4m (240s) | Spectrum showing reliability vs. autonomy as complexity scales |
| `02-bounded-cycles-and-fanout-fanin` | Fan-Out/Fan-In Parallelism & Bounded Cycles | 4m (240s) | `generate -> critique -> refine` loop with explicit max-iteration circuit breaker |
| `03-typed-shared-state-vs-message-arrays` | Typed Shared State vs. Raw Message Arrays | 3m (180s) | Messy 40-message blob vs. clean typed state struct passed between nodes |

---

### `core/08-durable-execution-hitl` — Durable Execution & Human-in-the-Loop (HITL)
*Making long-running AI workflows survive real-world failures.*

| Lesson Slug | Title | Target | HyperFrames Visual Spine |
| :--- | :--- | :---: | :--- |
| `01-checkpointing-and-crash-recovery` | Checkpointing State for Crash Recovery | 4m (240s) | Workflow crashing at step 7 of 10 and resuming from persisted checkpoint |
| `02-human-in-the-loop-interrupts` | Human-in-the-Loop Approval Interrupts | 4m (240s) | State graph pausing before a high-stakes write, waking on approval token |
| `03-async-queues-and-background-runs` | Decoupling Slow Agent Runs onto Async Queues | 3m (180s) | HTTP timeout failure refactored into immediate job ID + async worker + status stream |

---

### `core/10-evals-datasets-regression` — Evals, Datasets & Regression Testing
*Replacing vibes-based testing with measurable engineering quality.*

| Lesson Slug | Title | Target | HyperFrames Visual Spine |
| :--- | :--- | :---: | :--- |
| `01-building-golden-datasets` | Building Golden Datasets from Real Failure Modes | 3m (180s) | Production edge cases distilled into versioned regression test cases |
| `02-two-tier-evals-code-and-llm-judges` | Two-Tier Evals: Deterministic Checks + LLM Judges | 4m (240s) | Fast deterministic assertions filtering before calibrated rubric LLM judges |
| `03-ci-regression-gates-for-prompts` | Running AI Evals in CI Before Merging Changes | 4m (240s) | PR diff changing a prompt/model triggering automated pass-rate & latency delta checks |

---

### `core/11-observability-cost-control` — Observability, Tracing & Cost Control
*Seeing inside every run—and keeping the bill predictable.*

| Lesson Slug | Title | Target | HyperFrames Visual Spine |
| :--- | :--- | :---: | :--- |
| `01-opentelemetry-genai-conventions` | Vendor-Neutral Tracing with OpenTelemetry GenAI | 4m (240s) | One OTel instrumentation emitting spans to Langfuse, Jaeger, or self-hosted collectors |
| `02-debugging-multi-turn-agent-traces` | Debugging Multi-Turn Traces vs. Single-Span Latency | 3m (180s) | Waterfall trace revealing a sneaky tool retry loop burning 80% of tokens |
| `03-rate-limits-caching-and-token-caps` | 429 Backoff, Semantic Caching & Per-User Caps | 3m (180s) | Request burst hitting `429`, recovering via jittered backoff + fallback provider |

---

### `core/12-security-guardrails-prod` — Security, Guardrails & Production Deployment
*Shipping responsibly to real users.*

| Lesson Slug | Title | Target | HyperFrames Visual Spine |
| :--- | :--- | :---: | :--- |
| `01-prompt-and-indirect-injection-defense` | Defending Against Direct & Indirect Prompt Injection | 4m (240s) | Malicious instruction hidden in scraped webpage stopped by privilege separation |
| `02-enforcing-rbac-outside-the-prompt` | Never Trust the Prompt: Code-Level Tool RBAC | 4m (240s) | Tool execution checking caller JWT/RBAC claims in code before touching DB |
| `03-pii-redaction-and-zero-downtime-rollouts` | PII Redaction, Secret Isolation & Safe Rollouts | 3m (180s) | Logging scrubber + canary prompt/config rollout with instant rollback |

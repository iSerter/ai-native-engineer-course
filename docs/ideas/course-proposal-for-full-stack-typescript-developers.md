12-module curriculum designed for a modern **AI-Native Full-Stack Engineer** course. It is structured to move developers from *calling an API* to *shipping reliable, observable, cost-controlled, and well-designed AI systems*—and stays deliberately framework-agnostic at its core while leaning into TypeScript/full-stack ergonomics so the lessons stay relevant even as SDKs evolve.

### Course Philosophy & Target Outcome

* **Target Audience:** Full-stack developers (TypeScript/Node.js/Next.js or equivalent) who can already build CRUD apps, APIs, and databases, and want to ship production AI features and agentic workflows.
* **Core Thesis:** Probabilistic components (LLMs) must be wrapped in deterministic software engineering—typed contracts, bounded state machines, hybrid retrieval, automated evals, and durable infrastructure.
* **Capstone Arc:** Students build one evolving full-stack project across the 12 modules (e.g., an autonomous research & workflow workspace) that starts as a single structured API call and ends as a deployed, evaluated, multi-agent app with MCP support and human-in-the-loop approvals.

---

### The 12-Module Curriculum

| # | Module Title | Core Skill Layer | Concrete Lab / Deliverable |
| --- | --- | --- | --- |
| **01** | **The AI-Native Architecture Mindset** | Probabilistic vs. deterministic design | Refactor a "chat-only" spec into a hybrid rule + LLM architecture |
| **02** | **Model Routing & Provider-Agnostic APIs** | Inference economics & local/cloud parity | Build a unified LLM client switching cleanly between local (Ollama) and cloud APIs |
| **03** | **Structured Outputs & Prompt Engineering as Code** | Contracts, schemas, & validation | Build a Zod-validated extraction pipeline with automatic retry-on-parse-failure |
| **04** | **Tool Calling & Function Execution** | Action layers & sandboxing | Give an app safe, validated read/write tools with strict parameter checks |
| **05** | **Model Context Protocol (MCP) & Agent Interop** | Standards & ecosystem integration | Build and connect a stateless MCP server (tools, resources, OAuth/auth basics) |
| **06** | **Context Engineering & Modern RAG** | Retrieval, embeddings, & memory | Implement hybrid search (keyword + vector via `pgvector`) with reranking |
| **07** | **Stateful Workflows & Agent Orchestration** | Graphs, loops, & routing | Build a cyclic `generate → critique → refine` workflow (LangGraph.js / Mastra) |
| **08** | **Durable Execution & Human-in-the-Loop (HITL)** | Reliability & persistence | Add checkpointing, background queues, and approval interrupts that survive restarts |
| **09** | **AI-Native Product UX & Streaming Interfaces** | Frontend ergonomics & trust | Build a streaming UI with tool-call states, inline citations, and undo/edit controls |
| **10** | **Evals, Datasets & Regression Testing** | Quality assurance | Write CI-ready evals combining deterministic assertions + LLM-as-a-judge |
| **11** | **Observability, Tracing & Cost Control** | Ops, telemetry, & FinOps | Instrument runs with OpenTelemetry tracing, token budgets, caching, and `429` backoff |
| **12** | **Security, Guardrails & Production Deployment** | Safety & shipping | Harden against prompt injection, enforce RBAC on tools, and ship to production |

---

### Detailed Module Breakdown

#### **Module 01: The AI-Native Architecture Mindset**

*Why AI apps fail when treated like standard CRUD—and when **not** to use an LLM.*

* Mapping deterministic code (regex, SQL, business rules) vs. probabilistic steps (classification, synthesis, extraction).
* Latency, token, and reliability budgets: designing around non-zero failure rates.
* Anatomy of an AI request lifecycle: `Input → Context Assembly → Model Call → Validation → Action → State`.

#### **Module 02: Model Routing & Provider-Agnostic APIs**

*Avoiding vendor lock-in while optimizing cost and speed.*

* OpenAI-compatible interfaces and swapping seamlessly between local models (Ollama / LM Studio) and cloud providers.
* Tiered model routing: sending simple classification/formatting to small, cheap, or local models and reserving frontier models for complex reasoning.
* Handling context windows explicitly (preventing silent truncation in local runtimes) and understanding prompt caching.

#### **Module 03: Structured Outputs & Prompt Engineering as Code**

*Turning messy text generation into typed, reliable software contracts.*

* Treating prompts as versioned code assets (templating, separation of system instructions vs. user data).
* Enforcing strict JSON schemas using **Zod** (or equivalent type validators) and structured-output modes.
* Handling schema drift, partial/streaming JSON, and self-healing validation loops.

#### **Module 04: Tool Calling & Function Execution**

*Moving from text generation to real-world actions.*

* Designing clean tool interfaces (clear names, atomic scopes, concise descriptions that reduce hallucinated arguments).
* Parallel tool execution, idempotency, and safe error-message design so the LLM can recover from tool failures instead of crashing.
* Dry-run modes and read-only vs. destructive tool separation.

#### **Module 05: Model Context Protocol (MCP) & Agent Interop**

*Connecting your app cleanly to external tools and exposing your product to other agents.*

* Understanding MCP primitives (tools, resources, prompts) and the shift toward the stateless protocol core introduced in the 2026-07-28 MCP specification.
* Building an HTTP-native MCP server with proper capability discovery, caching, and graceful degradation.
* Authentication hardening: moving past pasted API keys toward OAuth 2.1 / OIDC patterns and scoped permissions.

#### **Module 06: Context Engineering & Modern RAG**

*Giving models the exact right information—no more, no less.*

* Why naive chunking + vector search fails in production.
* **Hybrid retrieval:** combining full-text/BM25 keyword search with vector embeddings (e.g., `pgvector` or SQLite vector extensions), plus metadata filtering and reranking.
* **Context budgeting:** deduplicating retrieved chunks, summarizing long conversation histories, and pruning intermediate tool payloads so models stay accurate and fast.

#### **Module 07: Stateful Workflows & Agent Orchestration**

*Building multi-step systems without infinite loops.*

* Choosing the right abstraction: single LLM call → sequential chain → router → state machine / graph (comparing lightweight SDKs like Vercel AI SDK with graph runtimes like LangGraph.js and Mastra).
* Implementing fan-out/fan-in parallelism, conditional edges, and bounded cyclic loops (always enforcing max-iteration caps).
* Shared typed state vs. passing raw message arrays everywhere.

#### **Module 08: Durable Execution & Human-in-the-Loop (HITL)**

*Making long-running AI workflows survive real-world failures.*

* Checkpointing state to Postgres/SQLite so a workflow failing at step 7 of 10 resumes cleanly instead of restarting from scratch.
* Pausing execution for human approval before high-stakes actions (sending emails, modifying production data, spending money).
* Moving slow multi-step runs off synchronous HTTP requests onto background queues and async task patterns.

#### **Module 09: AI-Native Product UX & Streaming Interfaces**

*Why a raw chat box is rarely the best interface.*

* Streaming tokens, partial structured objects, and live tool-execution status indicators.
* Designing for uncertainty: inline citations, confidence cues, transparent failure states, and one-click retry/edit/undo flows.
* Generative UI patterns—rendering interactive components (forms, cards, approval diffs) directly inside AI responses.

#### **Module 10: Evals, Datasets & Regression Testing**

*Replacing "vibes-based testing" with measurable quality.*

* Building a golden dataset from real edge cases and user failures.
* **Two-tier evaluation:** deterministic assertions (schema validity, regex, exact tool args, latency) paired with **LLM-as-a-judge** rubrics for tone, relevance, and factual grounding.
* Running evals in CI before merging prompt changes, RAG tweaks, or model upgrades.

#### **Module 11: Observability, Tracing & Cost Control**

*Seeing inside every run—and keeping the bill predictable.*

* Instrumenting apps once with **OpenTelemetry** GenAI conventions so traces can flow to backends like Langfuse, LangSmith, or self-hosted collectors without lock-in.
* Debugging multi-turn agent failures (distinguishing single-span latency/cost issues from whole-conversation goal failures).
* Rate-limit resilience (`429` exponential backoff + fallback providers), semantic caching, and per-user token/cost caps.

#### **Module 12: Security, Guardrails & Production Deployment**

*Shipping responsibly to real users.*

* Defending against prompt injection, indirect injection (via scraped web pages/emails), and tool-poisoning attacks.
* Enforcing authorization *outside* the prompt (RBAC checks inside tool code, never trusting the LLM to enforce permissions).
* Capstone deployment checklist: environment/secret isolation, logging redaction (PII), monitoring alerts, and zero-downtime prompt/config rollouts.

---

### Suggested Pacing & Course Packaging

* **Format:** 12 weekly modules (or a 4-week intensive at 3 modules/week), pairing a 15-minute conceptual breakdown with a 45-minute build lab.
* **Zero-Cost Learner Path:** Encourage students to do Modules 01–08 using **Ollama / LM Studio** or free-tier APIs (Google AI Studio / OpenRouter `:free`) so nobody hits a paywall while learning.
* **Bonus "Indie Maker / Solo Builder" Track:** Add an optional lesson in Module 02/11 on **self-hosting embeddings + observability on a single cheap VPS/Docker stack**—a practical differentiator that most enterprise-focused AI courses completely skip.

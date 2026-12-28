# AI Agent SDKs & Libraries Catalog (`modules/kits/`)

While the three core learning paths teach **framework-agnostic engineering fundamentals**, engineers in production must choose and master concrete SDKs and agent development kits.

Each kit under `modules/kits/` is a compact **2–4 lesson mini-module** (1–5 min per lesson: *Mental Model & Architecture*, *Hands-On Build*, and *Production Trade-offs / When to Choose It*). Learners can study any kit standalone or drop it into the corresponding module of their chosen language course.

---

## TypeScript / Node.js Kits

| Kit Ref | SDK / Library | Planned Lessons (1–5 min each) | Plugs Into Course Modules |
| :--- | :--- | :--- | :--- |
| `kits/ts-vercel-ai-sdk` | **Vercel AI SDK** | 1. Unified Providers & `generateObject` · 2. Tool Loops & Multi-Step Execution · 3. Streaming UI & Generative Components | TS Mod 02, 04, 09 |
| `kits/ts-mastra` | **Mastra** | 1. Mastra Architecture (Agents, Workflows, Memory) · 2. Typed Graph Workflows & Suspend/Resume · 3. Built-in Evals & Trade-offs vs. Raw SDKs | TS Mod 07, 08, 10 |
| `kits/ts-langgraph` | **LangGraph.js** | 1. State Graphs, Reducers & Conditional Edges · 2. Postgres Checkpointers & Interrupts · 3. Debugging & When LangGraph Pays Off | TS Mod 07, 08 |
| `kits/ts-openai-claude-agents` | **OpenAI Agents SDK & Claude Agent SDK (TS)** | 1. OpenAI Agents SDK: Handoffs & Guardrails · 2. Claude Agent SDK: Tool Loops & Subagents · 3. Choosing Minimal Agent SDKs vs. Graph Runtimes | TS Mod 04, 07 |

---

## Python Kits

| Kit Ref | SDK / Library | Planned Lessons (1–5 min each) | Plugs Into Course Modules |
| :--- | :--- | :--- | :--- |
| `kits/py-pydantic-ai` | **PydanticAI** | 1. Dependency Injection & Typed `RunContext` · 2. Validated Outputs & Tool Retries · 3. Testing with `TestModel` & Logfire/OTel | Py Mod 03, 04, 10 |
| `kits/py-langgraph` | **LangGraph (Python)** | 1. TypedDict/Pydantic State Graphs & Cycles · 2. Durable Checkpointing & HITL `interrupt()` · 3. Subgraphs & Multi-Agent Supervisor Patterns | Py Mod 07, 08 |
| `kits/py-google-adk` | **Google ADK (Python)** | 1. Agent Hierarchy (LLM, Sequential, Parallel, Loop Agents) · 2. Sessions, Artifacts & MCP Toolsets · 3. Built-in Trajectory Evaluation | Py Mod 05, 07, 10 |
| `kits/py-openai-claude-agents` | **OpenAI Agents SDK & Claude Agent SDK (Python)** | 1. OpenAI Agents SDK: Handoffs, Tracing & Guardrails · 2. Claude Agent SDK: Autonomous Tool Loops & Hooks · 3. Comparing Runtime Control & Lock-in | Py Mod 04, 07, 12 |
| `kits/py-framework-showdown` | **Python Framework Showdown** | 1. One Spec, Four Builds (Raw SDK vs. PydanticAI vs. LangGraph vs. CrewAI) · 2. Debuggability, Latency & Token Overhead Comparison · 3. Decision Matrix for Teams | Py Mod 07 |

---

## Go Kits

| Kit Ref | SDK / Library | Planned Lessons (1–5 min each) | Plugs Into Course Modules |
| :--- | :--- | :--- | :--- |
| `kits/go-official-sdks` | **Official Go Provider SDKs** | 1. Clean Interface Over OpenAI, Anthropic & Google GenAI Go SDKs · 2. Structured JSON Outputs & Streaming Readers · 3. Context Cancellation & Retry Middleware | Go Mod 02, 03 |
| `kits/go-google-adk` | **Google ADK for Go** | 1. Composing Go Agents & Tool Callbacks · 2. Session Services & Runner Lifecycle · 3. Deploying Go ADK Services with OTel | Go Mod 07, 08 |
| `kits/go-genkit-and-eino` | **Firebase Genkit (Go) & CloudWeGo Eino** | 1. Typed Flows & Tooling in Genkit for Go · 2. Graph/Chain Orchestration in CloudWeGo Eino · 3. Choosing Idiomatic Go Libraries vs. Custom Loops | Go Mod 04, 07 |

---

## Cross-Language Standards & Infrastructure Kits

| Kit Ref | Technology / Standard | Planned Lessons (1–5 min each) | Plugs Into Course Modules |
| :--- | :--- | :--- | :--- |
| `kits/cross-mcp-deep-dive` | **Model Context Protocol (MCP)** | 1. Stateless Streamable HTTP & JSON-RPC Anatomy · 2. Cross-Language Interop (TS Client ↔ Python/Go Servers) · 3. OAuth 2.1, Capability Caching & Testing | All Courses Mod 05 |
| `kits/cross-temporal-ai-agents` | **Temporal Durable Execution** | 1. Workflows vs. LLM Activities (Deterministic Replay) · 2. Signals & Queries for Human-in-the-Loop · 3. Retries, Heartbeats & Long-Running Agent Scale | All Courses Mod 08 |
| `kits/cross-otel-genai-stack` | **OpenTelemetry GenAI + Self-Hosted Stack** | 1. `gen_ai.*` Semantic Attributes & Span Topology · 2. Docker Compose Stack: OTel Collector + Langfuse on a Single VPS · 3. Cost Dashboards & Budget Alerts | All Courses Mod 11 |
| `kits/cross-local-inference` | **Local Inference (Ollama, LM Studio, vLLM)** | 1. Zero-Cost Local Dev Parity & Context Length Gotchas · 2. Local Embeddings + Structured Output Reliability · 3. Graduating to vLLM for Self-Hosted Production | All Courses Mod 02, 06 |

---

## Decision Matrix: Picking an Agent Kit

| If your primary priority is... | TypeScript | Python | Go |
| :--- | :--- | :--- | :--- |
| **Minimal abstraction & full control** | Vercel AI SDK / Official SDKs | Official SDKs + Pydantic v2 | Official Provider Go SDKs |
| **Type-safe apps with clean DI** | Mastra / Vercel AI SDK | PydanticAI | Genkit (Go) / Custom Adapter |
| **Complex cyclic graphs & HITL** | LangGraph.js / Mastra | LangGraph | CloudWeGo Eino / Custom FSM + Temporal |
| **Multi-agent hierarchies & evals** | OpenAI / Claude Agent SDK | Google ADK / OpenAI Agents SDK | Google ADK for Go |
| **Mission-critical durability** | Temporal TS + Postgres | Temporal Python + Postgres | Temporal Go + Postgres |

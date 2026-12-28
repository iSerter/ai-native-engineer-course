# AI-Native Engineer — Learning Paths (`courses/`)

Each course in this directory is a complete **12-module learning path** tailored to a distinct software engineering role and language ecosystem. Rather than duplicating conceptual explanations across languages, all three paths compose **34 shared conceptual lessons** from [`modules/core/`](../docs/curriculum/core-modules-plan.md) with language-specific labs (`modules/{ts,py,go}/`) and elective deep-dives from the **[AI Agent SDKs & Libraries Catalog](../docs/curriculum/agent-kits-catalog.md)**.

---

## Path Comparison

| Attribute | [TypeScript Full-Stack](./typescript-fullstack/README.md) | [Python Agents & Backend](./python-agents/README.md) | [Go Systems & Infra](./go-systems/README.md) |
| :--- | :--- | :--- | :--- |
| **Course ID** | `typescript-fullstack` | `python-agents` | `go-systems` |
| **Target Audience** | Full-stack TS/Node/Next.js developers | Python backend, data & agent engineers | Go backend, platform & infra engineers |
| **Primary Stack** | TypeScript 5, Node 22, Next.js, Zod, Drizzle, `pgvector`, Vercel AI SDK, LangGraph.js / Mastra, MCP TS SDK, OTel | Python 3.12+, `uv`, FastAPI, Pydantic v2, SQLAlchemy/`pgvector`, PydanticAI, LangGraph, Google ADK, FastMCP, `pytest`, OTel | Go 1.24+, `net/http`, `errgroup`, Official Go SDKs, Google ADK / Genkit / Eino, MCP Go SDK, `pgx`+`pgvector`, Temporal, SSE/gRPC, OTel |
| **Module 09 Specialization** | AI-Native Product UX & Streaming GenUI | Sandboxed Code Execution & Async Agent Workers | High-Throughput AI Gateways, SSE/gRPC & Load Shedding |
| **Capstone Project** | [**Atlas Workspace**](./typescript-fullstack/capstone.md) | [**Meridian Agent Service**](./python-agents/capstone.md) | [**Sentinel AI Platform**](./go-systems/capstone.md) |
| **Zero-Cost Learner Path** | Ollama / LM Studio / free-tier cloud APIs (Mods 01–08) | Ollama / LM Studio / free-tier cloud APIs (Mods 01–08) | Ollama / LM Studio / free-tier cloud APIs (Mods 01–08) |

---

## Cross-Course 12-Module Sharing Matrix

| # | Module Theme | Shared Core Lessons (`modules/core/`) | TS Track (`modules/ts/`) | Python Track (`modules/py/`) | Go Track (`modules/go/`) |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **01** | AI-Native Architecture Mindset | 3 shared lessons | 2 TS lab lessons | 2 Py lab lessons | 2 Go lab lessons |
| **02** | Model Routing & Provider-Agnostic APIs | 3 shared lessons | 2 TS lab lessons | 2 Py lab lessons | 2 Go lab lessons |
| **03** | Structured Outputs & Prompts as Code | 3 shared lessons | 2 TS lab lessons | 2 Py lab lessons | 2 Go lab lessons |
| **04** | Tool Calling & Function Execution | 3 shared lessons | 2 TS lab lessons | 2 Py lab lessons | 2 Go lab lessons |
| **05** | MCP & Agent Interop | 3 shared lessons | 2 TS lab lessons | 2 Py lab lessons | 2 Go lab lessons |
| **06** | Context Engineering & Modern RAG | 4 shared lessons | 2 TS lab lessons | 2 Py lab lessons | 2 Go lab lessons |
| **07** | Stateful Workflows & Orchestration | 3 shared lessons | 2 TS lab lessons | 2 Py lab lessons | 2 Go lab lessons |
| **08** | Durable Execution & HITL | 3 shared lessons | 2 TS lab lessons | 2 Py lab lessons | 2 Go lab lessons |
| **09** | **Role Specialization** | *(Track-specific)* | 4 TS UX/GenUI lessons | 4 Py Sandbox/Worker lessons | 4 Go Gateway/Streaming lessons |
| **10** | Evals, Datasets & Regression Testing | 3 shared lessons | 2 TS lab lessons | 2 Py lab lessons | 2 Go lab lessons |
| **11** | Observability, Tracing & Cost Control | 3 shared lessons | 2 TS lab lessons | 2 Py lab lessons | 2 Go lab lessons |
| **12** | Security, Guardrails & Production | 3 shared lessons | 2 TS lab lessons | 2 Py lab lessons | 2 Go lab lessons |

Run `pnpm status` at any time to inspect live completion counts and estimated video runtimes across all courses.

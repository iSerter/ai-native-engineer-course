# Task 4: Python lessons

**Status:** In progress. Module 1 is in review. Needs the [core lessons](./02-core-lessons.md) and the lab decisions from [TypeScript](./03-typescript-lessons.md).

## Goal

Tutorials, slides and working labs for the 26 lessons specific to this course: 25 labs and 1 concept lesson. Together the labs build [Meridian Agent Service](../courses/python-agents/capstone.md), one milestone per module.

## Notes

- **Write it as Python, not translated TypeScript.** Same ideas, but idiomatic `uv`, FastAPI, Pydantic v2, `asyncio` and `pytest`.
- **Module 9 runs code written by a model.** Its lab must limit CPU, memory, time and network access, and say clearly what the sandbox does not protect against.

## Decided with module 1

- [x] **The example.** The same lamp shop and people as in the core lessons, but another job: Meridian answers questions about the shop's orders. The model turns a question into a query, and code counts.
- [x] **The tools.** `uv`, FastAPI, Pydantic v2, `mypy --strict` and `pytest`, on Python 3.12 or newer. `pnpm labs:check` covers them.
- [x] **Saved replies.** Recorded with Claude Haiku 5.5 through the `claude` command, from an empty folder and without tools. Trying each lab with a real local model is still open, as in TypeScript.

## Still open

- [ ] **Module 2:** LiteLLM or our own thin adapter? The folder's name says LiteLLM, and the lesson's title doesn't.
- [ ] **Module 6:** PostgreSQL without Docker. `pixeltable-pgserver` may work. Test it with pgvector and BM25 first.
- [ ] **Module 9:** needs a container runtime on the computer that writes and checks it.

## Modules

The number is the lesson count. The text is what the learner has at the end.

- [x] `py/01-hybrid-architecture-lab` (2): Refactor a brittle Python prompt script into a hybrid rule + LLM FastAPI service skeleton.
- [ ] `py/02-litellm-and-local-routing` (2): Async Python model gateway switching seamlessly between Ollama and cloud providers with tiered routing.
- [ ] `py/03-pydantic-extraction-pipelines` (2): Pydantic v2 extraction pipeline with semantic validators and automatic retry-on-validation-error.
- [ ] `py/04-typed-tools-and-dry-runs` (2): Typed async tool registry with dependency injection, dry-run guards, and structured error recovery.
- [ ] `py/05-fastmcp-and-auth-python` (2): Stateless HTTP MCP server and OAuth-authenticated Python agent client.
- [ ] `py/06-hybrid-rag-reranking-py` (2): Hybrid BM25 + pgvector retrieval service with cross-encoder reranking and token-budgeted context assembly.
- [ ] `py/07-multi-agent-graphs-py` (2): Cyclic multi-agent research & critique graph with typed Pydantic state and strict iteration budgets.
- [ ] `py/08-durable-agents-hitl-py` (2): Checkpointed multi-agent workflow with webhook/API approval interrupts and async background workers.
- [ ] `py/09-sandboxed-code-and-workers` (4): Isolated container/microVM code-execution tool with resource caps, artifact storage, and FastAPI SSE event stream.
- [ ] `py/10-pytest-evals-and-judges-py` (2): CI-ready pytest evaluation harness measuring retrieval precision, tool trajectory accuracy, and rubric scores.
- [ ] `py/11-otel-langfuse-finops-py` (2): OTel-traced Meridian Agent Service with semantic caching, 429 retry policies, and per-tenant spend caps.
- [ ] `py/12-injection-defense-deploy-py` (2): Production-hardened Meridian Agent Service with RBAC middleware, injection barriers, and containerized deployment.

## Done when

- Every lesson meets the checklist in [the task list](./README.md).
- Someone can start at module 1 with a clean machine and finish with a running Meridian Agent Service, using only the published material.

# AI-Native Engineer Courses

A free, modular, multi-track engineering curriculum designed to take software engineers from *calling an LLM API* to *shipping reliable, observable, cost-controlled, and well-architected AI-native systems*.

Each lesson is crafted as a focused **1–5 minute micro-lesson** with three synchronized deliverables (plus optional runnable labs):
1. **Markdown Tutorial** (`tutorial.md`) — concise technical guide with worked examples.
2. **HTML/CSS Slideshow** (`slides/index.html`) — browser-native 16:9 deck powered by a shared zero-dependency slide engine.
3. **HyperFrames Explainer Video** (`video/`) — deterministic HTML-to-video motion graphics built from a shared design system.

---

## Learning Paths

| Course / Path | Audience & Focus | Capstone Project | Status |
| :--- | :--- | :--- | :--- |
| **[AI-Native Full-Stack Engineer (TypeScript)](./courses/typescript-fullstack/README.md)** | Full-stack TS/Node/Next.js engineers shipping end-to-end AI apps & streaming GenUI | *Atlas Workspace* (autonomous research & workflow app) | Planned |
| **[AI-Native Backend & Agent Engineer (Python)](./courses/python-agents/README.md)** | Python backend/data engineers building typed agent APIs, RAG & sandboxed workers | *Meridian Agent Service* (multi-agent research & ops API) | Planned |
| **[AI-Native Systems & Infrastructure Engineer (Go)](./courses/go-systems/README.md)** | Go systems/platform engineers building AI gateways, MCP servers & durable runners | *Sentinel AI Platform* (high-throughput gateway & runner) | Planned |
| **[AI Agent SDKs & Libraries Catalog](./docs/curriculum/agent-kits-catalog.md)** | Modular hands-on tutorials & trade-off comparisons across Vercel AI SDK, Mastra, LangGraph, PydanticAI, Google ADK, OpenAI/Claude SDKs, Genkit, Eino, MCP & Temporal | Standalone & drop-in electives across all 3 paths | Planned |

See [courses/README.md](./courses/README.md) for the cross-course module sharing matrix and [docs/curriculum/core-modules-plan.md](./docs/curriculum/core-modules-plan.md) for the 34 shared language-agnostic conceptual lessons (`modules/core/`).

---

## Repository Structure

```text
├── courses/                  # 3 course manifests (course.yaml), syllabi & capstone specs
├── modules/                  # Reusable lesson units (core/, ts/, py/, go/, kits/)
├── packages/
│   ├── design-tokens/        # tokens.json (source), generated tokens.css, self-hosted fonts
│   ├── figures/              # Drawing helpers for tutorial figures
│   └── slide-deck/           # Zero-dependency slide engine, layout reference deck & dev server
├── templates/lesson/         # Starter tutorial, slideshow & HyperFrames explainer video
├── website/                  # Public course website (static Next.js export)
├── schemas/                  # JSON Schemas for course.yaml, module.yaml, lesson.yaml
├── tooling/                  # Validation, scaffolding, token sync, status & video helpers
├── tasks/                    # What is left to build, in order
└── docs/                     # Architecture guides, curriculum blueprints & proposals
```

---

## Quickstart & Authoring Commands

Install tooling dependencies (Node.js 22+ and `pnpm` 9+ required):

```bash
pnpm install
```

Common workflows:

```bash
# Validate all course/module/lesson YAML manifests & template contracts
pnpm validate

# View curriculum progress & runtime budgets across all courses
pnpm status

# Launch the local HTML/CSS slideshow preview server
pnpm slides:dev

# Photograph every slide of a deck and check its text
pnpm look templates/lesson

# Scaffold a new module or lesson from templates/lesson/
pnpm new:module --track core --slug 01-ai-native-mindset --title "The AI-Native Architecture Mindset"
pnpm new:lesson --track core --module 01-ai-native-mindset --slug 01-probabilistic-vs-deterministic --title "Probabilistic vs. Deterministic Design" --kind concept --duration 180

# Regenerate tokens.css from tokens.json and sync it into the video projects
pnpm tokens:sync

# Preview the course website with drafts, or build it into website/out
pnpm site:dev
pnpm site:build

# Check, snapshot, or preview a HyperFrames video project
pnpm video:check templates/lesson/video
pnpm video:snapshot templates/lesson/video --at 2,9,14,19
pnpm video:preview templates/lesson/video
```

Read the full authoring guide in [docs/architecture/authoring-and-production-workflow.md](./docs/architecture/authoring-and-production-workflow.md).

See [tasks/](./tasks/README.md) for what is being built next.

---

## License

Copyright © 2026 [Ilyas Serter](https://iserter.com). Licensed under the [GNU General Public License v3.0](./LICENSE).

The bundled Inter and JetBrains Mono fonts keep their own SIL Open Font License, included in [packages/design-tokens/fonts/](./packages/design-tokens/fonts/).

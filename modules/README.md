# Reusable Curriculum Modules (`modules/`)

All course content lives here as self-contained, reusable modules organized by track. Courses under [`courses/`](../courses/README.md) assemble these modules via declarative `course.yaml` manifests.

## Track Directories

| Directory | Contents | Reused By |
| :--- | :--- | :--- |
| `modules/core/` | Language-agnostic conceptual lessons (mental models, architecture, economics, RAG, evals, security) | All 3 courses |
| `modules/ts/` | TypeScript/Node.js/Next.js implementation labs & GenUI lessons | `typescript-fullstack` |
| `modules/py/` | Python/FastAPI/Pydantic implementation labs & sandboxed worker lessons | `python-agents` |
| `modules/go/` | Go/pgx/concurrency implementation labs & AI gateway lessons | `go-systems` |
| `modules/kits/` | Focused 2–4 lesson tutorials on specific AI Agent SDKs, frameworks & standards | Electives / swap-ins across courses |

> **Current Phase:** Directory structure is initialized and ready for authoring. No lesson directories have been created yet—use `pnpm new:module` and `pnpm new:lesson` when starting production of each module.

## Anatomy of a Module & Lesson

```text
modules/<track>/<module-slug>/
├── module.yaml
└── lessons/
    └── <NN-lesson-slug>/
        ├── lesson.yaml       # Validated by schemas/lesson.schema.json (60-300s duration)
        ├── tutorial.md       # Written markdown tutorial
        ├── slides/
        │   └── index.html    # HTML/CSS slideshow using packages/slide-deck/
        ├── video/            # Self-contained HyperFrames project (1920x1080 @ 30fps)
        │   ├── hyperframes.json
        │   ├── SPEC.md
        │   ├── index.html
        │   ├── compositions/
        │   └── assets/
        └── lab/              # Optional (for kind: lab | kit): starter/ + solution/
```

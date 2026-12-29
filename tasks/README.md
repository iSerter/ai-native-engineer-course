# Tasks

What is left to build, in the order I suggest doing it.

| # | Task | Size | Phase | Depends on |
| :---: | :--- | :--- | :---: | :--- |
| 1 | [Pilot module](./01-pilot-module.md) | 3 lessons and 1 video | 1 | — |
| 2 | [Shared core lessons](./02-core-lessons.md) | 31 lessons, as 10 tasks | 1 | 1 |
| 3 | [TypeScript lessons](./03-typescript-lessons.md) | 26 lessons, *Atlas Workspace* | 1 | 1 |
| 4 | [Python lessons](./04-python-lessons.md) | 26 lessons, *Meridian Agent Service* | 1 | 3 |
| 5 | [Go lessons](./05-go-lessons.md) | 26 lessons, *Sentinel AI Platform* | 1 | 3 |
| 6 | [Videos](./06-videos.md) | 112 videos, about 7.4 hours | 2 | 1, then lesson by lesson |
| 7 | [Course website](./07-course-website.md) | Built; needs a host and lessons | 1–3 | 1 |
| 8 | [Agent kits](./08-agent-kits.md) | 16 kits, 48 lessons | Optional | 3–5 |

**Phases:** 1 is tutorials and slides, 2 is videos on YouTube, 3 is videos embedded in the repo and website.

**Take one module at a time, in every task.** Three or four lessons that share an example are the right amount to write and review together.

Tasks 2 and 3 go together: write the core lessons of a module, then its TypeScript labs. That finishes one whole course first and tests each idea in code before Python and Go repeat it.

## Rules for every task

- **All lessons are free.** No accounts, gating or paid tiers.
- **Lesson status lives in `lesson.yaml` and `course.yaml`**, not here. The checklists below track modules only. `pnpm status` shows the totals.
- **A shared core lesson appears in three `course.yaml` files.** Change its status in all three.
- **Follow** the [workflow guide](../docs/architecture/authoring-and-production-workflow.md), or start with the skills in `.agents/skills/`, which give the order of work.

## When a lesson is done (phase 1)

- [ ] The tutorial teaches one idea, reads in 3–6 minutes and follows one real example from start to finish
- [ ] Library names, APIs, prices and model names were checked against current official docs, with links
- [ ] Code in the tutorial and slides has been run
- [ ] The deck has 6–10 slides with speaker notes. `pnpm look` passes and every picture has been opened
- [ ] The takeaway sentence is identical in the tutorial and the last slide
- [ ] `summary`, `tags` and `prerequisites` in `lesson.yaml` are written by hand, not left as scaffolded
- [ ] Labs: the starter runs, the solution passes its tests, and the free local path works where the course promises one (modules 1–8)
- [ ] A fresh reviewer (`lesson-reviewer`) has read it, and its “must fix” findings are fixed
- [ ] Ilyas has reviewed it
- [ ] `pnpm validate` passes, and the page looks right in `pnpm site:dev`

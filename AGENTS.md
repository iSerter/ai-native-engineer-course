# Agent guide

Free courses for software engineers building reliable AI systems, in TypeScript, Python and Go. Each lesson has a tutorial, a slide deck and later a video.

## Read first

1. [tasks/README.md](./tasks/README.md): the task order, shared rules and the checklist for a finished lesson. Then read your own task file.
2. [Workflow guide](./docs/architecture/authoring-and-production-workflow.md): how to write tutorials, slides and videos.
3. [Core modules plan](./docs/curriculum/core-modules-plan.md): titles, lengths and visual ideas for the shared lessons.

Skills for the main jobs are in `.agents/skills/`: `write-lesson`, `make-lesson-video` and `review-lesson`. Claude Code and Antigravity both load them.

Copy from `templates/lesson/` (a sample lesson) and `packages/slide-deck/reference/slides/index.html` (every slide layout).

## Commands

```bash
pnpm install
pnpm validate      # manifests, tokens, contrast; run before finishing any work
pnpm status        # progress per course
pnpm new:module    # scaffold; run without arguments to see the options
pnpm new:lesson
pnpm slides:dev    # preview decks
pnpm labs:check    # tests the labs; add a name such as ts/01 to check only some
pnpm look          # photograph a deck or page and check its text; run without arguments for help
pnpm site:dev      # preview the website, drafts included
pnpm site:build    # production build, published lessons only
pnpm tokens:sync   # after editing tokens.json
```

## Where things live

- `courses/*/course.yaml`: lesson order, titles and status for each course
- `modules/<track>/<module>/lessons/<lesson>/`: the lessons. Tracks are `core`, `ts`, `py`, `go` and `kits`
- `packages/`: design tokens, the slide engine and figure helpers, shared by everything
- `website/`: static Next.js site generated from the files above

## Rules

**Content**
- One idea per lesson, taught through one real example from start to finish.
- Write plainly, for working engineers. No hype or filler.
- Check APIs, model names, prices and specs against current official docs, and link them. Never invent benchmarks or numbers.
- Run all code before including it.
- `core` lessons stay language-neutral: pseudocode, JSON, SQL or diagrams.
- Replace all scaffolded sample text, including `summary`, `tags` and `prerequisites` in `lesson.yaml`.
- The takeaway sentence is identical in the tutorial, the last slide and the video.
- A video is its own film, not an animated slideshow. It shares the lesson's idea, example and visual language, but should use whatever storytelling and motion design teaches the idea best.

**Design**
- Solid outlines are deterministic code; dashed outlines are the model. Colours carry meaning only, as defined in the workflow guide.
- Slides are a fixed 1920×1080 canvas sized in `px`, never `vw`. Body text is at least 28px, labels at least 22px.
- Run `pnpm look <lesson>` and open every picture before calling a deck done.

**Files**
- Don't edit generated files: `tokens.css` (edit `tokens.json`), `figures/*.svg` (edit `figures/build.mjs`), `video/assets/cues.js` and `timing.json` (edit `narration.json`), `website/public/content/`, `website/out/`.
- Keep `status` the same in `lesson.yaml` and every `course.yaml` that lists the lesson. Core lessons are in all three.
- Only Ilyas approves a lesson as `published`. Stop at `in_review`.
- Don't commit rendered videos, secrets or API keys.

**Git**
- Work on `main` unless told otherwise. Commit or push only when asked.
- Other agents may be working in this repo. Stage only the files you changed, and leave changes you didn't make alone.
- Commit messages look like `feat(core): add latency budgets lesson`.

## When you finish

Tick off the work in the task file, run `pnpm validate`, and report what you checked, what you didn't and any decisions left for Ilyas.

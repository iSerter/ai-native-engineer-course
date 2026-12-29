# Authoring & Production Workflow

This document defines how every lesson across **AI-Native Engineer** courses is designed, authored, reviewed, and verified.

---

## Core Design Principles

1. **Micro-Lesson Scope (1–5 Minutes):** Every lesson teaches **one** engineering concept, pattern, or concrete build step targeting **60–300 seconds** of video runtime (enforced by `schemas/lesson.schema.json`).
2. **Write Once, Compose Everywhere:** Language-agnostic architecture, retrieval, eval, observability, and security concepts live in `modules/core/` and are reused across the TypeScript, Python, and Go courses without duplicating tutorials, slides, or videos.
3. **One Visual Language:** Slides (`packages/slide-deck/`) and HyperFrames videos (`video/`) share the same tokens, the same 1920×1080 pixel sizes and the same rule: **solid outlines are deterministic, dashed outlines are probabilistic.** Colour only ever carries the meanings below; it is never decoration.
   - **Blue (`--ane-deterministic`):** Deterministic code, typed schemas, policy rules, state machines.
   - **Violet, dashed (`--ane-probabilistic`):** LLMs, reasoning, generation, synthesis.
   - **Amber (`--ane-action`):** Tool calling, MCP servers, external side effects.
   - **Teal (`--ane-context`):** Hybrid RAG, embeddings, memory, streaming telemetry.
   - **Red (`--ane-guardrail`):** Evals, failure modes, rate limits, security & guardrails.

   Each concept has four tokens: the base for strokes and fills, `-ink` for text, `-soft` for panel fills and `-border` for quiet outlines. Use `-ink` for words; the base colours are too light to read on white. To change a token, edit `packages/design-tokens/tokens.json` and run `pnpm tokens:sync`. `pnpm validate` fails if the CSS is stale or a text colour drops below 4.5:1.

---

## End-to-End Lesson Production Pipeline

### Step 1: Scaffold the Module & Lesson
Use the repository scaffolder instead of creating files manually:

```bash
# If starting a new module
pnpm new:module \
  --track core \
  --slug 01-ai-native-mindset \
  --title "The AI-Native Architecture Mindset"

# Scaffold a lesson inside that module
pnpm new:lesson \
  --track core \
  --module 01-ai-native-mindset \
  --slug 01-probabilistic-vs-deterministic \
  --title "Probabilistic vs. Deterministic Design" \
  --kind concept \
  --duration 180
```

Pass `--lab` (or `--kind lab`) for hands-on language lessons to automatically create `lab/starter/` and `lab/solution/`.

### Step 2: Author the Markdown Tutorial (`tutorial.md`)
Keep `tutorial.md` focused and readable in 3–6 minutes:
- **Why This Matters:** Ground the lesson in a concrete failure mode or engineering bottleneck.
- **Mental Model:** One crisp diagram or request-flow map.
- **Worked Example:** Follow one real input end-to-end (code snippet or architecture trace).
- **Common Pitfalls:** 2–4 real production traps to avoid.
- **Key Takeaway:** One memorable sentence (reused verbatim in the closing slide and closing video scene).

### Step 3: Build the HTML/CSS Slideshow (`slides/index.html`)
Distill `tutorial.md` into **6–10 visual slides**:
- Pick a layout by what the slide has to do. `packages/slide-deck/reference/slides/index.html` shows them to copy from:

  | `data-layout` | Use it for |
  | :--- | :--- |
  | `title` | The opening slide: lesson name and one visual |
  | `section` | A change of topic in a longer deck |
  | `statement` | One claim worth a whole slide |
  | `diagram` | How parts connect: `.flow` with `.node`, `.link` and an `.envelope` |
  | `comparison` | The same questions asked of two approaches (`table.compare`) |
  | `code` | Up to about 15 lines, with `data-lines="4-6"` on the lines that matter |
  | `trace` | One real input followed through every stage |
  | `takeaway` | The closing sentence, usually with `data-theme="ink"` |

- Add `data-theme="ink"` to make a slide dark. Keep it for openings, section breaks and the takeaway.
- Write sizes in `px` for the 1920×1080 canvas, never `vw`: body text at least 28px, labels at least 22px.
- Use `.step` classes for progressive reveals rather than dropping dense walls of text at once. A `.link` appears with the node it points at.
- Add concise `<aside class="notes">...</aside>` speaker notes per slide—these directly seed your video narration script.
- Preview with `pnpm slides:dev`, or just open the file in a browser, and inspect keyboard flow, overview grid (`O`), speaker notes (`N`), and print-to-PDF layout.

### Step 4: Storyboard & Compose the HyperFrames Video (`video/`)
Follow the HyperFrames explainer contract:
1. **Write `video/SPEC.md` first:** Define the exact shot sheet, narration beats (~19 spoken words per scene when narrated, or concise on-screen lines up to ~10 words when silent), and concrete visual metaphor (one diagram that grows, before/after flip, or worked example trace).
2. **Author modular scenes under `video/compositions/`:**
   - One scene per `<template>` file with matching host `id`, `data-composition-id`, and `window.__timelines["<id>"]`.
   - Use `fromTo` tweens (never `from`), animate inner elements (never `display`/`visibility`/`autoAlpha` on `.clip`), keep text inside the 80% title-safe box, and use the bundled fonts (`Inter`, `JetBrains Mono`).
   - To draw a line on, use `pathLength="1000"` and tween `strokeDashoffset` from 1000 to 0. With `pathLength="1"` the line pops in at the end instead.
   - Keep all asset paths local (`assets/...`). Run `pnpm tokens:sync` if design tokens change.
3. **Verify before rendering:**
   ```bash
   pnpm video:check modules/<track>/<module>/lessons/<lesson>/video
   pnpm video:snapshot modules/<track>/<module>/lessons/<lesson>/video --at 2,8,14
   pnpm video:preview modules/<track>/<module>/lessons/<lesson>/video
   ```
4. **Render when approved:**
   ```bash
   npx --yes hyperframes render modules/<track>/<module>/lessons/<lesson>/video --quality delivery -o out.mp4
   ```
   *(Rendered `.mp4` files are `.gitignore`d by default; distribute via releases or object storage.)*

### Step 5: Validate & Update Course Status
Update `status` in `lesson.yaml` and the corresponding `courses/*/course.yaml` entries (`planned` → `drafting` → `in_review` → `published`), then run:

```bash
pnpm validate
pnpm status
```

The website shows a lesson once its status in `course.yaml` **and** `lesson.yaml` is `published`. After uploading a video to YouTube, add its id to `lesson.yaml` as `youtube_id` and the lesson page embeds it. See [website/README.md](../../website/README.md).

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

Pass `--lab` (or `--kind lab`) for hands-on language lessons to automatically create `lab/starter/` and `lab/solution/`. Phase 1 lessons scaffold with `deliverables.video: false` and no `video/` folder; add the video scaffold in Phase 2 with `pnpm new:video`.

#### Labs

- **Each `lab/solution/` is a complete, runnable project.** The next lab's `lab/starter/` is a copy of it, so learners can join at any lab. `lab/lab.json` names the lab before it (`from`, or `null` for the first) and every file that the new starter changes on purpose (`changed`).
- **Tests use the language's own test runner and saved model replies.** They are free, need no key and give the same result every time. Save real replies, and say which model gave them and when. Passing the solution's tests against a real local model is a separate check before publishing.
- **A starter type checks and starts, and at least one of its tests fails.** The learner's job is to make them pass.
- `pnpm labs:check` checks all of this, also in CI. `pnpm labs:check ts/01` checks one module, and `--files` only compares files. It covers the `ts` and `py` tracks so far.
- **Python labs are `uv` projects** with a `src/meridian/` package and Python 3.12 or newer. Learners and `labs:check` use the same four commands: `uv sync`, `uv run mypy` (strict), `uv run pytest` and `uv run meridian`. The server reads its port from `PORT`.
- TypeScript module 7 uses LangGraph.js. Mastra has its own kit.

### Step 2: Write the tutorial (`tutorial.md`)
It should read in 3–6 minutes. Keep the five headings the template has.

- **Why This Matters:** one real failure, told in a few sentences, before any theory.
- **Mental Model:** one idea and one picture.
- **Worked Example:** one real input followed from start to finish. `core` lessons use pseudocode, JSON or SQL; labs use runnable code.
- **Common Pitfalls:** two to four mistakes, each with what to do instead.
- **Key Takeaway:** one sentence, repeated word for word on the last slide and in the video.

What the pilot module taught us:

- **Run the example before you write about it.** Build it as a small script, then write down what happened. In lesson 3 this moved a failure to a different stage from the one we had planned.
- **Let a script do every sum.** The first draft of lesson 2 had a timeout and a retry that could not fit inside its own deadline.
- **Teach today's failure.** Structured outputs have mostly ended the broken JSON reply. A valid reply that says something false is the failure readers will meet.
- **Don't use a model's own confidence score as a gate.** Ask for something code can check, such as a quote.
- **Say what can still go wrong.** Readers trust a lesson that states its limits.
- **Label made-up data.** If a result is an illustration, say so next to it.

**Figures** are SVG files in `figures/`, drawn by `figures/build.mjs` with the helpers in `packages/figures/figure.mjs`. Edit the script and run it again; never edit the SVG. The website places them in the page, and GitHub shows them as images.

**Links to other lessons** point at the other tutorial, such as `../01-probabilistic-vs-deterministic/tutorial.md`. The website turns them into page links. Everything else must be a full web address.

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
  | `visual` | A picture that fills the slide, placed by hand on the 1920×1080 canvas |
  | `takeaway` | The closing sentence, usually with `data-theme="ink"` |

- **Give each slide one main object, and make it large.** Show the real thing: the receipt, the message, the record, the query. Three small cards in a row is the layout to avoid.
- For `visual` slides, place pieces with `.abs` and inline positions. `.desk` is the grey ground, `.paper` a real document, `.huge` the number a slide is about, `.stamp` a mark across a paper and `.mono` what a machine reads.

- Add `data-theme="ink"` to make a slide dark. Keep it for openings, section breaks and the takeaway.
- Write sizes in `px` for the 1920×1080 canvas, never `vw`: body text at least 28px, labels at least 22px.
- Use `.step` classes for progressive reveals rather than dropping dense walls of text at once. A `.link` appears with the node it points at.
- In `data-layout="code"` slides, count blank lines when setting `data-lines="..."` so highlights start on code, not empty separator lines. `slide-deck.js` highlights `ts`, `python`, `go`, `json`, `sql`, and `yaml`.
- Avoid unspaced em-dashes in short `.lead` lines where line-wrapping can strand a leading `—` on the next line; prefer commas or spaced dashes.
- Add concise `<aside class="notes">...</aside>` speaker notes per slide; they are for presenting the deck, and the video gets its own script.
- Look at every slide before calling a deck done:

  ```bash
  pnpm look core/01-ai-native-mindset/02-latency-token-reliability-budgets
  ```

  This photographs each slide at 1920×1080 with its steps shown, makes contact sheets in `.look/`, and fails on text that is too small, clipped, off the slide or on top of other text. It can't judge whether a slide is clear or good-looking, so open the pictures. Then use `pnpm slides:dev` to click through the steps in order and check the overview (`O`), notes (`N`) and print layout.
- Look at the lesson page on a phone-sized screen too, with `pnpm site:dev` running. Decks are copied when the site starts, so restart it after changing one.

  ```bash
  pnpm look http://localhost:3000/courses/typescript-fullstack/core/01-ai-native-mindset/<lesson>/ --width 390
  ```

### Step 4: Storyboard & Compose the HyperFrames Video (`video/`)
**The video is a film, not an animated slideshow.** It keeps the lesson's one idea, worked example, colour meanings and takeaway. Everything else is open: choose the storyline, pictures, camera and sound that teach the idea best, and use the full range of motion design and HyperFrames. If a scene looks like a slide with fades, redesign it.

When a lesson's tutorial and slides are approved, scaffold its `video/` project first:

```bash
pnpm new:video core/01-ai-native-mindset/01-probabilistic-vs-deterministic
```

This copies a small working film from `templates/lesson/video/`, puts in the lesson title and takeaway, and sets `deliverables.video: true` in `lesson.yaml`. The finished film to learn from is lesson 1's. Then:

1. **Write three storylines first, in words only.** They should be three different films. Pick one and keep the others in `STORYLINES.md`. Then write the script in `narration.json` and the look, motion and shots in `SPEC.md`.
2. **Build the scenes under `video/compositions/`:**
   - One scene per `<template>` file with matching host `id`, `data-composition-id`, and `window.__timelines["<id>"]`.
   - Use `fromTo` tweens (never `from`), animate inner elements (never `display`/`visibility`/`autoAlpha` on `.clip`), keep text inside the 80% title-safe box, and use the bundled fonts (`Inter`, `JetBrains Mono`).
   - To draw a line on, use `pathLength="1000"` and tween `strokeDashoffset` from 1000 to 0. With `pathLength="1"` the line pops in at the end instead.
   - Keep all asset paths local (`assets/...`). `pnpm tokens:sync` copies the design tokens and both fonts into every video project; run it if either changes. Text measured for a mark or mask needs `font-optical-sizing: none`, as in the pilot film.
3. **Voice, timing and sound come from three files in `video/`:**
   - `narration.json` is the script. `[ticket]ticket` names the moment a word is spoken, and scenes ask for `cue("ticket")` instead of a number. `pnpm video:voice <lesson>` makes several takes of each line with local Voicebox, keeps the one that best matches the script, and writes `assets/cues.js`, `captions.vtt` and the clips in `index.html`. Change a line, run it again, and the film retimes itself.
   - **Before the voice exists**, `pnpm video:voice <lesson> --draft` writes estimated timings, so scenes can be designed straight away. It won't overwrite a real voice.
   - `sound.json` is the music and effects plan, placed by the same cues. `STABLE_AUDIO_DIR=<checkout> pnpm video:music <lesson>` makes the sounds with local Stable Audio 3. Every effect needs a visible cause.
   - Audio files are not in git. Back up `assets/audio/` with the rendered video, because a new take never sounds the same.
   - **Licence:** Stable Audio 3 uses the [Stability AI Community License](https://stability.ai/community-license-agreement). Commercial use is free under US$1M in annual revenue but needs registration with Stability AI. You own what you generate. Read the current terms before a commercial release.
4. **Verify before rendering:**
   ```bash
   pnpm video:check modules/<track>/<module>/lessons/<lesson>/video
   pnpm video:snapshot modules/<track>/<module>/lessons/<lesson>/video --at 2,8,14
   pnpm video:preview modules/<track>/<module>/lessons/<lesson>/video
   ```
5. **Render when approved:**
   ```bash
   npx --yes hyperframes render modules/<track>/<module>/lessons/<lesson>/video --quality delivery -o out.mp4
   ```
   *(Rendered `.mp4` files are `.gitignore`d by default; distribute via releases or object storage.)*
6. **Check the rendered file, not only the preview.** Look at frames taken from the MP4 (fonts can differ from snapshots), transcribe it against `narration.json`, and measure it: −16 to −14 LUFS, true peak at or below −1 dB.

### Step 5: Validate & Update Course Status
Update `status` across `lesson.yaml` and every matching `courses/*/course.yaml` entry in one command (`planned` → `drafting` → `in_review` → `published`), then validate:

```bash
pnpm lesson:status core/01-ai-native-mindset/01-probabilistic-vs-deterministic in_review
# Or update a whole module at once:
pnpm lesson:status core/01-ai-native-mindset published

pnpm validate
pnpm status
```

`pnpm validate` checks JSON schemas, deliverable files, asset links in the slides and tutorial, the takeaway in all its places, comments left over from the template, `course.yaml` ↔ `lesson.yaml` status parity, and synced `tokens.css` across both the template and every lesson's `video/` project.

The website shows a lesson once its status in `course.yaml` **and** `lesson.yaml` is `published`. After uploading a video to YouTube, add its id to `lesson.yaml` as `youtube_id` and the lesson page embeds it. See [website/README.md](../../website/README.md).

---
name: write-lesson
description: Writes or rewrites a course lesson in this repo, meaning its tutorial, figures and slide deck. Use when asked to write, draft, redo or improve a lesson or a module. Don't use for lesson videos (use make-lesson-video) or for judging a finished lesson (use review-lesson).
---

# Write a lesson

The rules are in `AGENTS.md` and steps 1–3 of `docs/architecture/authoring-and-production-workflow.md`. Read both first. This is the order of work that produced the pilot module.

## 1. Learn the standard

Read one finished lesson in full before writing: the tutorial, the figure script and the deck of `modules/core/01-ai-native-mindset/lessons/01-probabilistic-vs-deterministic/`. Then read the neighbouring lessons of the one you are writing, so the running example, names and numbers carry on.

## 2. Settle four things in a few lines

- **The failure:** what goes wrong for a working engineer who doesn't know this? It must be one people meet today.
- **The one idea.** If you need "and", it is two lessons.
- **The example:** one real input, with real names and numbers, that shows the failure and then the fix.
- **The takeaway:** one plain sentence that someone could repeat to a colleague.

The blueprint's visual ideas are suggestions. Replace one if you have a clearer picture.

## 3. Make the example work

Build it as a small script outside the repo. Run the failure, the fix, the edge cases and every sum. Write down the real output. Check each API, price, default and limit in the official docs, and keep the links. If a run surprises you, that surprise usually belongs in the lesson.

Reviews keep finding the same gaps here:

- **Port the pseudocode as printed**, with the functions, limits and timeouts of the earlier lessons it builds on. Most bugs were in what the sketch left out: errors nobody caught, a retry on top of a retry, a field the earlier function never returned.
- **Test a rule on examples written after you chose it.** One rule in module 2 looked good on the first 40 messages and failed on the next 40.
- **Price every kind of mistake**, including the extra work for people, before you say that something saves money.
- **Name what you measured:** the model, the settings, how many runs. Never let a cloud model take the blame for a result from a laptop model.
- **Keep it light on the machine.** Ilyas works on a laptop with limited memory, so don't run batches or large models in local Ollama. Reuse saved replies, such as the 80 in module 2's routing lesson, or use a stand-in server with fixed replies. If a lesson needs new model output, ask first.
- Save test inputs, replies and a small script in the lesson's `data/` folder, and link to it on GitHub, so readers can check your numbers.

## 4. Write the tutorial

- `pnpm new:lesson`, then fill in the template's five headings.
- Start with the failure. No introduction, no "in this lesson".
- Short sentences and common words. Explain a term the first time it appears.
- Every number comes from step 3 or has a link. Label illustrations as illustrations.
- Draw figures with `figures/build.mjs`, and open them to check.
- Read it once as a tired engineer on a phone. Cut whatever they would skip.

## 5. Build the deck

Six to ten slides that tell the same story in pictures. Plan them first: for each slide, one sentence for what it shows and one for what it proves. Each slide has one large main object. Don't paste tutorial paragraphs. Put what the speaker says in the notes.

## 6. Check it

1. `pnpm look <track>/<module>/<lesson>`, then open **every** picture, not only the sheets. Fix and repeat.
2. Look at the lesson page at 1280 and 390 wide.
3. Ask the `lesson-reviewer` agent for a review. Tell it only which lesson to read, not what you intended. Without agents, start a new session and use `review-lesson`.
4. Fix what it finds and run the affected checks again.
5. `pnpm lesson:status <lesson> in_review`, `pnpm validate`, and tick the task file.

Stop at `in_review`. Tell Ilyas what you checked, what you didn't and what is left to decide.

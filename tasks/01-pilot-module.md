# Task 1: Pilot module

**Status:** In review. All three lessons are written; publishing waits for Ilyas.

## Goal

Take the first module, `core/01-ai-native-mindset`, all the way through, so the format is settled before it is repeated more than a hundred times.

1. `01-probabilistic-vs-deterministic` (3 min)
2. `02-latency-token-reliability-budgets` (3 min)
3. `03-anatomy-of-an-ai-request` (3 min)

Titles, lengths and visual ideas are in the [core modules plan](../docs/curriculum/core-modules-plan.md).

## Fix the tooling first

- [x] **Stop scaffolding the sample video into every lesson.** `pnpm new:lesson` copies the template's video, so phase 1 lessons would all carry an unrelated one. Scaffold with `video: false` and no `video/` folder, and add `pnpm new:video` to create it in phase 2.
- [x] **Add a command that sets a lesson's status everywhere.** Today that means editing `lesson.yaml` and up to three `course.yaml` files by hand.
- [x] **Keep video tokens in sync.** `pnpm validate` checks the template's copy of `tokens.css` but not the copies inside lessons.

## Work

- [x] Write and review lesson 1: tutorial, then slides
- [x] Update the templates and workflow guide with what lesson 1 taught us, and add skills for the next lessons
- [x] Write lessons 2 and 3, and fix what a fresh reviewer found in them
- [ ] Ilyas reviews lessons 2 and 3
- [ ] Make the video for lesson 1 (made; needs a new voice take once the clearer clone is ready) and settle the open questions in [the video task](./06-videos.md)
- [ ] Set the three lessons to `published`

## Done when

- The three lessons meet the checklist in [the task list](./README.md) and appear in a production site build.
- Ilyas is happy to have every other lesson look and read like these.

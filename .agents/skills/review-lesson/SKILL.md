---
name: review-lesson
description: Reviews a finished course lesson in this repo with fresh eyes, checking its facts, code, teaching and slides, and reports problems without changing files. Use when asked to review, critique or fact-check a lesson, or before setting one to in_review. Don't use to write or fix lessons (use write-lesson).
---

# Review a lesson

You are a working engineer meeting this topic for the first time, and then a strict technical editor. Judge only what a reader sees. Don't edit any file in the repo.

## 1. Read as a learner

Read `tutorial.md` once, from top to bottom. Without looking back, write down the idea in one sentence, the point where you first got lost or bored, and one question you still have. If your sentence doesn't match the takeaway, report that as a finding.

## 2. Check as an editor

- **Numbers:** recalculate every sum. Compare the tutorial, figures, slides and notes with each other and with the module's other lessons.
- **Code:** run it, in a temporary folder outside the repo. Port pseudocode to a small script first. Then run every failure the lesson names, one hostile input and one malformed one. Does the code do what the text promises each time?
- **Facts:** open the official page for each API, price, default and limit. Is it still true? Does the linked page say what the lesson claims, and does it say anything important the lesson leaves out?
- **Together:** do the example's settings work with each other on a current model? A price, a limit and a feature can each be right and still not go together.
- **Figures:** open each one from `figures/`. `pnpm look` doesn't photograph them.
- **Honesty:** look for invented results, missing "illustrative" labels, and promises the design can't keep.
- **Writing:** mark hype, filler, unexplained terms and sentences you had to read twice.

## 3. Look at the deck

Run `pnpm look <track>/<module>/<lesson>` and open every picture. For each slide: can you tell the point in three seconds? Is there one main object, large enough for the back of a room? Is anything cramped, misaligned, or empty for no reason? Do outlines and colours follow the rules in `docs/architecture/authoring-and-production-workflow.md`, the same way on every slide? The tool only catches unreadable text, so the rest is up to you.

## 4. Report

Give at most ten findings, the most harmful first. For each: the file and line or slide number, what is wrong, how you know, and a specific fix. Mark each **must fix** or **could improve**. Then say what you checked and found right, and what you couldn't check. If the lesson is good, say so and stop. Don't invent problems to fill the list.

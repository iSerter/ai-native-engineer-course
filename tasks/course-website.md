# Task: Course website

**Status:** Later. Not started; nothing here is final.

## Goal

A public website for the courses: read the tutorials, step through the slides and, once they exist, watch the videos.

## Phases

| Phase | Content | Website |
| :--- | :--- | :--- |
| 1 | Markdown tutorials and HTML/CSS slides | Not needed yet; can be built any time after a few lessons exist |
| 2 | Videos produced and uploaded to YouTube | — |
| 3 | Video links added to the repo | Tutorials, slides and embedded videos, deployed |

## Hosting: to decide

| | GitHub Pages | Next.js on Coolify |
| :--- | :--- | :--- |
| Good for | A free, static site rebuilt on every push | Accounts, progress tracking, payments, search or AI features |
| Cost | No server to run | A server and deployments to look after |
| Limits | Static files only | None that matter here |

**Suggestion:** build it as a static site first. All the content is already files, and a static Next.js export runs on either host, so this choice can wait until the site needs accounts or payments.

## What the repo already provides

- **Structure:** `courses/*/course.yaml` and `lesson.yaml` hold the order, titles, summaries, durations and status, enough to generate every page and the navigation.
- **Slides:** decks use only relative paths, so they work under any base path. Adding `?embed` hides the controls for use in an `<iframe>`; a click or arrow key moves forward, and `#slide-3` opens a given slide.
- **Look:** `packages/design-tokens/` has `tokens.css` (light and dark) and `fonts.css`, so the site can match the slides.

## Work, when it starts

1. Decide on hosting, and whether the content is free, gated or paid.
2. Add an optional `youtube_id` field to `schemas/lesson.schema.json` (phase 2 or 3).
3. Build the pages: home, course, and lesson (video, tutorial, slides, previous/next).
4. Copy each deck, plus `packages/slide-deck` and `packages/design-tokens`, into the build with their relative paths kept.
5. Show only lessons with status `published`.
6. Add titles, descriptions, social images and a sitemap.
7. Deploy from the main branch.

## Open questions

- Which domain: a subdomain of sagegrids.com, a separate domain, or github.io?
- Should slides be indexed by search engines, or only the lesson pages?
- Is the repo itself going to be public? GitHub Pages on a free plan requires it.

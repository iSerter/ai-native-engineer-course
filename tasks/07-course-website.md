# Task 7: Course website

**Status:** Built in `website/`, not published yet. See [website/README.md](../website/README.md) for how to run and publish it.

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

## Work

- [x] Optional `youtube_id` field in `schemas/lesson.schema.json`
- [x] Home, course and lesson pages (video, slides, tutorial, previous/next)
- [x] Decks copied into the build with their relative paths kept
- [x] Only `published` lessons get a page; drafts show in `pnpm site:dev`
- [x] Titles, descriptions, canonical links, social image, sitemap
- [x] Workflow that builds on every push and can deploy to GitHub Pages
- [ ] Choose the host and domain, then turn on publishing
- [ ] Publish the first lessons, from the [pilot module](./01-pilot-module.md)
- [ ] Phase 3: add each `youtube_id` as [videos](./06-videos.md) are uploaded

## Decisions made while building

- **Static export.** It runs on GitHub Pages or Coolify, so the host can still be chosen later.
- **Slides are not indexed.** Search engines are sent to the lesson page, which has the tutorial text.
- **The repository is public**, so GitHub Pages is available for free.

- **All lessons stay free**, so the site needs no accounts, payments or server.

## Open question

- Which address: github.io, a subdomain of iserter.com or sagegrids.com, or a separate domain? Only `SITE_URL` changes.

# Task 6: Videos

**Status:** Not started. Phase 2. The first one is made in the [pilot module](./01-pilot-module.md).

## Goal

One 1–5 minute explainer per lesson, uploaded to YouTube. The three courses need 112 videos, about 7.4 hours in total. The 34 shared core lessons are about 2 of those hours.

## Decide with the first video

- [ ] **Voice:** Ilyas, a generated voice, or silent with on-screen text. Suggestion: narrated, because three minutes of silent text is hard to follow. Your own voice builds the most trust; a generated one is much easier to correct when a library changes.
- [ ] **Music and sound effects:** which, if any, and under what licence.
- [ ] **YouTube:** channel, playlists (one per course), title format and thumbnail template.
- [ ] **Lab videos:** motion graphics suit concepts. Labs may work better as code walkthroughs or screen recordings.

## Order

1. Core lessons, since each video serves all three courses
2. TypeScript, then Python and Go

Only start a video when its tutorial and slides are approved. Changing a script is far cheaper than changing a video.

## For each video

- [ ] `video/SPEC.md` with the shot sheet and script, based on the speaker notes
- [ ] Scenes built from the lesson's own diagram, matching its slides
- [ ] `pnpm video:check` has no errors, and snapshots have been looked at
- [ ] Ilyas has approved the preview
- [ ] Rendered, watched from start to finish, and uploaded with captions
- [ ] Description links to the lesson page and the repo
- [ ] `youtube_id` added to `lesson.yaml`, and the video plays on the lesson page

Rendered files stay out of git. Keep the masters somewhere backed up.

# Task 6: Videos

**Status:** Phase 2. The first one is made in the [pilot module](./01-pilot-module.md). The two films for `py/01` have a review voice from the existing clone, and wait for Ilyas's approval. Still to do: the clearer voice, music, effects and render.

## Goal

One 1–5 minute explainer per lesson, uploaded to YouTube. The three courses need 112 videos, about 7.4 hours in total. The 34 shared core lessons are about 2 of those hours.

## Decide with the first video

- [x] **Voice:** Ilyas's cloned voice, `Ilyas-Speaking-English`, from local Voicebox. `pnpm video:voice` reads the script from `video/narration.json`, looks the voice up by name and keeps the best of several takes of each line.
- [ ] **A clearer voice clone.** The current one comes from one short sample. Ilyas will record a longer one. Then regenerate the pilot video's voice and render it again before it is published.
- [x] **Music and sound effects:** Both, from local Stable Audio 3 with `pnpm video:music`, planned in `video/sound.json`. A quiet bed that ducks under the voice, and effects only where something visible causes them. Commercial use needs registration with Stability AI first.
- [ ] **Local settings in `.env`:** the video tools read `STABLE_AUDIO_DIR` (needed for `pnpm video:music`, and not set yet), `VOICEBOX_URL` and `WHISPER_MODEL` (both optional) from the environment only. Add a committed `.env.example`, let the tools load `.env`, and fill in the real paths. `.env` is already in `.gitignore`.
- [ ] **Backup:** choose where rendered videos and `video/assets/audio/` are kept, since neither is in git.
- [ ] **YouTube:** channel, playlists (one per course), title format and thumbnail template.
- [x] **Lab videos:** a film about the idea, with one or two short pieces of the lab's real code. The step-by-step work stays in the tutorial. Decided with the films for `py/01`.

## Order

1. Core lessons, since each video serves all three courses
2. TypeScript, then Python and Go

Only start a video when its tutorial and slides are approved. Changing a script is far cheaper than changing a video.

## For each video

- [ ] `video/SPEC.md` with the storyline and shot sheet, and the script in `video/narration.json`
- [ ] Designed as a film in its own right, not an animated copy of the slides: same idea, example, colours and takeaway, but its own storyline, pictures and motion
- [ ] `pnpm video:check` has no errors, and snapshots have been looked at
- [ ] Ilyas has approved the preview
- [ ] Rendered, watched from start to finish, and uploaded with captions
- [ ] Description links to the lesson page and the repo
- [ ] `youtube_id` added to `lesson.yaml`, and the video plays on the lesson page

Rendered files stay out of git. Keep the masters somewhere backed up.

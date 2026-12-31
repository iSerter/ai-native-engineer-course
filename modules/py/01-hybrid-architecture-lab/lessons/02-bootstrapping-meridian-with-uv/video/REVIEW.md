# Review: Three milliseconds

2:26, 1920×1080, 30 fps. The voice is a **review take** with the existing clone, `Ilyas-Speaking-English`. It needs a new take once the clearer clone exists. No music, effects or render yet.

## Creative calls

- The waits are real time. If the freeze feels long, that is the point.
- `uv`, the settings and `asyncio.wait()` stay in the tutorial.
- Not built: *One clerk* and *The slow day* (see `STORYLINES.md`).

## Measured

- `hyperframes check`: no errors. Warnings kept: the outline of a circle around the word "Mia" is reported as a line through text, and it isn't one.
- Voice: every scene at −15 LUFS in stereo, peaks at −2 dB, 171 words a minute while speaking (the aim is about 150). Transcribed again with a larger speech model: the words match the script, after swapping one take in `block` that sounded like "lock" instead of "log".

## Looked at

- With the real voice timing: every scene at several moments, and every cut from −0.2 s to +0.6 s.
- With the draft timing: one sheet at phone size.

## Not checked

- Nobody has listened to the voice or watched the film at full speed yet.
- A new voice take changes the timing again, so each scene has to be looked at again after it.
- `sound.json` is a plan. No sound has been generated.

## Weakest shot

- The start of `replay`: two names on an empty axis, until Mia asks.

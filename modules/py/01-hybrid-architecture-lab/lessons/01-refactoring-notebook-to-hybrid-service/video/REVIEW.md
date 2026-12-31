# Review: The missing lamp

2:34, 1920×1080, 30 fps. The voice is a **review take** with the existing clone, `Ilyas-Speaking-English`. It needs a new take once the clearer clone exists. No music, effects or render yet.

## Creative calls

- One idea only. The rights check and the cost column stay in the tutorial.
- The mistake in October is made up, and the frame says so.
- Not built: *The meeting* and *The counter* (see `STORYLINES.md`).

## Measured

- `hyperframes check`: no errors. Warnings kept: `z-index: -1` in `split` is safe, because the stage is its own stacking context.
- Voice: every scene at −15 LUFS in stereo, peaks at −2 dB, 171 words a minute while speaking (the aim is about 150). Transcribed again with a larger speech model: the words match the script, apart from "ask" for "asked" in `floor`.

## Looked at

- With the real voice timing: every scene at several moments, and every cut from −0.2 s to +0.6 s.
- With the draft timing: one sheet at phone size.

## Not checked

- Nobody has listened to the voice or watched the film at full speed yet.
- A new voice take changes the timing again, so each scene has to be looked at again after it.
- `sound.json` is a plan. No sound has been generated.

## Weakest shot

- `runs`: the thirty circles and the two bars are the closest that this film comes to a slide.

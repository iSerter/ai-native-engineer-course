# Film spec: Sample Lesson: Deterministic Wrappers Around LLMs

1920×1080, 30 fps. Script: `narration.json`. Timing: `assets/cues.js`, written by `pnpm video:voice`. Sound: `sound.json`.

This folder holds a 20-second sample, so you can see how scenes, cues and sound fit together. Replace the script, the scenes and every line below. `modules/core/01-ai-native-mindset/lessons/01-probabilistic-vs-deterministic/video/` is the finished film to learn from.

**Takeaway:** Put every model call inside code that checks it.

## Promise

What can a viewer who writes software every day do after watching that they couldn't do before? One sentence.

## Storylines

Write three before choosing, in words only. They should be three different films, not one film in three styles. Keep the other two in `STORYLINES.md`.

## Look

| | |
| :-- | :-- |
| Grounds | Desk `#ececf0` for the world and for code; ink `#141416` for the model and the close |
| Hero size | The main object covers at least 40% of the frame |
| Type | Inter 650–750, tight. JetBrains Mono for what a machine reads. Nothing smaller than 40 px |
| Meaning | Blue solid = code. Violet dashed = model. Teal = context. Amber = something changed in the world. Red = failure |

## Motion

- A thing appears when the voice names it. Ask for `cue("name")`, never a number of seconds.
- Use `film.ease` by role: `enter`, `move`, `camera`, `exit`, `land`.
- Scenes hand over through something on screen. At most a third are hard cuts.
- Text that has landed holds still while it is read.
- Banned: fade-and-slide-up as the default entrance, three cards in a row, bullets, glows, gradients, drifting titles.

## Shots

| Scene | Picture | Leaves through |
| :-- | :-- | :-- |
| `hook` | What the customer wrote, and the quote the model made up | The dashed outline stays |
| `concept` | The outline becomes the model. Code closes around it, four answers stop, one gets out | Cut |
| `takeaway` | The sentence and the course mark | Hold |

## Honesty

List every number, quote and result on screen, and where each was checked. Label anything that was drawn rather than measured.

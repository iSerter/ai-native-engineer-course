# Film spec: The missing lamp

1920×1080, 30 fps, about 2:47 with draft timing. Script: `narration.json`. Timing: `assets/cues.js`, written by `pnpm video:voice`. Sound: `sound.json`.

**Takeaway:** Let the model read the question, and let code count the answer.

## Promise

A viewer who has a notebook that asks a model for numbers should leave able to split the question: what the model has to read, and what code has to count.

## Look

| | |
| :-- | :-- |
| Grounds | Desk `#ececf0` for the world; ink `#141416` for code and the close |
| Hero size | The main object covers at least 40% of the frame |
| Type | Inter 650–750, tight, for words. JetBrains Mono for what a machine reads. Nothing that must be read is smaller than 42 px |
| Meaning | Blue solid = code. Violet dashed = model. Red = failure or doubt. No other colour |

## Motion

- A thing appears when the voice names it. All times come from cues, so a changed line retimes the film.
- `film.ease` by role: `enter`, `move`, `camera`, `exit`, `land`. Constant speed only for clocks and measured bars.
- Text that has landed holds still while it is read.
- Banned: fade-and-slide-up as the default entrance, three cards in a row, bullets, glows, gradients, drifting titles, corner labels.

## The world

`assets/shop.js` draws the shop floor from the lab's own `orders.csv`: 240 lamps in the order of the file, in the four shapes of the shop. A lamp is lit only if code counts it. The camera is the SVG's `viewBox`, so lamps stay sharp at every distance.

## Shots

| Scene | Picture | Leaves through |
| :-- | :-- | :-- |
| `two` | `$2,373.00` fills the frame, then makes room for `$2,224.00`. A red ring goes back and forth and can't decide | The answers are lifted off the floor |
| `floor` | From a few lamps to all 240. A dashed line around everything, and all of it goes into the model. 25 real answers, two of them red, and one gap with a question mark | The red answer drops |
| `split` | The question, as large as the frame. The words that need language and the words that need counting get different outlines, until the notebook's line swallows both | The question steps aside |
| `form` | The Pydantic class. Two words travel into it. A number tries all six fields and falls | The checked form moves up |
| `count` | **Key scene.** Code asks two questions of one lamp after the other. Lights go on, and only then do the counters move. Then three lamps for $149, and a ring that can't choose | The lights stay |
| `misread` | November turns over to October, and other lamps are lit. The answer says so itself, next to one that says nothing | Both answers leave, in opposite directions |
| `runs` | Thirty queries. Then 14.1 s and 0.9 s, drawn to scale | Fades to the close |
| `takeaway` | One lamp: dashed while the model reads, lit when code counts | Hold |

## Honesty

| On screen | Source |
| :-- | :-- |
| Both answers, 25 slips and which two are wrong | `../data/runs.json`, in the order of the runs. The slips show whole dollars |
| 240 lamps, which 22 light up, `$2,373.00`, the three for $149 | `../lab/solution/data/orders.csv` |
| "The notebook missed one of these" | 21 lamps instead of 22, and $149 less. Only the Corso costs $149, and three of them came back in November |
| 11 lamps, `$1,064.00` for October | Counted from the same file. The mistake itself is made up, and the frame says so |
| `read_as` text | Format of `read_as()` in the lab |
| 30 of 30, 14.1 s, 0.9 s | `../data/runs.json`, medians |
| Code | `query.py` and `numbers.py` in the lab. The options of `by` are shortened to `Literal[…]`. The two lines are the first and the last condition of `belongs()` |

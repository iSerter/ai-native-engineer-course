# Film spec: Three milliseconds

1920×1080, 30 fps, about 2:38 with draft timing. Script: `narration.json`. Timing: `assets/cues.js`, written by `pnpm video:voice`. Sound: `sound.json`.

**Takeaway:** Give every request one deadline and one record, and keep the event loop free to enforce them.

## Promise

A viewer who writes `async def` every day should leave able to say why a fast log can hide a slow service, and which line to look for.

## Look

| | |
| :-- | :-- |
| Grounds | Desk `#ececf0` for the world; ink `#141416` for the inside of the server, the log and the close |
| Hero size | The main object covers at least 40% of the frame |
| Type | Inter 650–750, tight, for words. JetBrains Mono for what a machine reads. Nothing that must be read is smaller than 42 px |
| Meaning | Blue solid = code. Violet dashed = model. Red = failure or doubt. No other colour |

## Motion

- A thing appears when the voice names it. All times come from cues, so a changed line retimes the film.
- `film.ease` by role: `enter`, `move`, `camera`, `exit`, `land`. Constant speed only for clocks and measured bars.
- Text that has landed holds still while it is read.
- Banned: fade-and-slide-up as the default entrance, three cards in a row, bullets, glows, gradients, drifting titles, corner labels.

## The two pictures

`assets/loop.js` draws both, so they look the same in every scene: a stopwatch on which one turn is 3 seconds, and the event loop as one hand that visits six requests.

**Waiting is shown in real time.** The stopwatch takes 2.8 s, the loop is stuck for 3.0 s, and Mia's bar needs 3 s to grow. Nothing else moves in that time.

## Shots

| Scene | Picture | Leaves through |
| :-- | :-- | :-- |
| `clocks` | `3 ms` fills the frame. A stopwatch pushes it aside and runs to 2.8 s. Both turn blue: both are right | The watch goes along to Omar |
| `outside` | Omar's question lies at the door of the server while the watch runs | The camera goes in through the server |
| `loop` | One hand, six requests, a bit of work at each stop. One request waits, and the hand passes it | Same ring |
| `block` | **Key scene.** The hand goes into Mia's call and stays there for 3 s. Then one step to Omar, and 3 ms | Ring and record part |
| `deadline` | Mia's envelope: ID, deadline, record. The bar runs through the deadline, because the hand that should look is inside the bar | The dark face of the loop grows over the frame |
| `fix` | The line that holds the loop, and the line that replaces it. The hand turns again while the thread works | Cut |
| `replay` | The same seconds on one axis. Then what is left: the old call runs on, until the client's own timeout | Cut |
| `takeaway` | The sentence, and the loop that keeps turning | Hold |

## Honesty

| On screen | Source |
| :-- | :-- |
| 3 ms and 2.8 s | `lab/solution/demo/slow_day.py` with the blocking call. Three more runs on 2026-12-31 gave 1 to 3 ms and 2.8 to 2.9 s |
| 3.0 s for Mia, with a deadline of 0.9 s | The same runs: 3,004 to 3,019 ms |
| "too late" after 901 ms, Omar's answer at once | The same demo with `to_thread`: 901 ms in three of three runs. Omar waited 6 to 22 ms. The blue mark is wider than that, so that it can be seen |
| Where the client timeout cuts the thread | Drawn, not measured |
| Six requests on the ring | A picture. A real loop has no fixed number and no fixed order |
| Code | `InThread` in `model.py`, before and after TODO 4 |

The demo is about ten times faster than real life. The film gives only the demo's own numbers.

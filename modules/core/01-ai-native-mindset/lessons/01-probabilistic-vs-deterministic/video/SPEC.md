# Film spec: Run it again

1920×1080, 30 fps, 2:32. Script: `narration.json`. Timing: `assets/cues.js`, written by `pnpm video:voice`. Sound: `sound.json`.

**Takeaway:** Let the model read. Let code decide.

## Promise

A viewer who writes software every day should leave able to ask one question of every line in a prompt: could code decide this?

## Look

| | |
| :-- | :-- |
| Grounds | Desk `#ececf0` for the world and for code's decisions; ink `#141416` for the prompt, the model and the logs |
| Hero size | The main object covers at least 40% of the frame, except where one word or number is the hero |
| Type | Inter 650–750 at −0.035 to −0.055em for headlines, JetBrains Mono for anything a machine reads. Nothing smaller than 41 px |
| Meaning | Blue solid = code. Violet dashed = model. Teal = context. Red = the failure. Amber = money moved. No other colour |

## Motion

| Role | Ease | Length |
| :-- | :-- | :-- |
| Arrive | `film.ease.enter` | 0.35–0.8 s |
| Move, camera | `film.ease.move`, `film.ease.camera` | 0.6–1.0 s; the pull-out is 2.7 s |
| Leave | `film.ease.exit` | 0.25–0.5 s |
| Hit | `power4.in`, then an elastic settle | 0.2 s + 0.5 s |

- A thing appears when the voice names it, never before. All times come from cues, so a changed line retimes the film.
- Text that has landed does not move while it is being read.
- Banned: fade-and-slide-up as the default entrance, three cards in a row, bullets, glows, particles, gradients, drifting titles, corner labels, a docked logo.

## Shots

| Scene | Picture | Leaves through |
| :-- | :-- | :-- |
| `receipt` | PAID lands on an $89.00 receipt. A ruler of days fills to 30, then runs on to 47. The service log says all is well | The log rises until it is the whole frame |
| `prompt` | The prompt that did it. The model swallows it whole and returns `{ "approve": true }`: right shape, wrong decision | The reply shrinks to a card |
| `again` | No. No. Yes. The camera pulls out: they are the first three of a hundred. Then look up against sample | The light half takes the frame |
| `rules` | **Key scene.** Each rule is asked "Could code decide this?" and turns over from dashed violet to solid blue. The three become one query, which gives the same answer every time | Everything leaves left; one rule stayed behind |
| `read` | The last rule becomes a question. The model marks the words, picks a reason and quotes. Code lays the quote back over the message | The desk stays |
| `hundred` | The hundred run into the day-30 wall. A person takes that ticket. Order #1043, day 6, goes through and is stamped: the opening picture, now earned | The model's dashed ring grows past the frame |
| `limit` | A mistake that could reach anything is closed inside three walls | The walls and the ring become the course mark |
| `takeaway` | The mark, the sentence, the next lesson | Hold |

## Honesty

- The hundred replies are drawn, not measured, and the frame says "An illustration, not a measurement". The voice gives no count.
- The orders, the message and the query match `tutorial.md`, where the query and the logic were run.

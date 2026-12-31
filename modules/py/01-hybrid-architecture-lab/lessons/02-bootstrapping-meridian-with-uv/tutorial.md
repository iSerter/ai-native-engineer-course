# Lab: Bootstrapping Meridian Agent Service with uv & Typed Envelopes

> **Track:** Python Agents · **Target Video Length:** 4 min · **Kind:** Lab

## Why This Matters

The service from the [last lab](../01-refactoring-notebook-to-hybrid-service/tutorial.md) counts correctly. Then the model has a slow day. Mia asks, the page gives up, and Mia asks again. We played it through with a slow stand-in for the model, about ten times faster than in real life: the page gives up after 1 second.

```text
Mia sees:                  (page gave up), (page gave up), (page gave up)
model calls still running: 3
records:                   none
```

FastAPI doesn't stop your function when the page goes away. So three model calls are still running for a page that is closed, and when Mia writes to support, there's nothing to look up.

Then we made it worse, with one ordinary mistake. Mia's call used a client library without `async`. Omar only wanted a quick number, and waited 2.8 seconds for it.

---

## Mental Model

Put each request into an **envelope**. It has an ID from the start, one deadline for everything, and exactly one ending, which leaves a record.

![An envelope around four steps: read the request, ask the model, check the reply, count.](./figures/envelope.svg)

But who watches the clock? In `asyncio`, it's the **event loop**: one thread that takes turns between all requests. A deadline is just another thing that it has to get to. If one call blocks the loop, no deadline works, for anybody.

![Above, Mia's blocking call holds the event loop for 3 seconds. Mia's deadline passes, and Omar waits 2.8 seconds. Below, the call has its own thread: Mia's deadline works, and Omar has an answer at once.](./figures/blocked-loop.svg)

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/py/01-hybrid-architecture-lab/lessons/02-bootstrapping-meridian-with-uv/lab). You need [uv](https://docs.astral.sh/uv/getting-started/installation/), and no API key.

```bash
cd starter && uv sync
uv run pytest                      # 12 of 50 fail
uv run python demo/slow_day.py     # the slow day from above
```

### 1. The same start on every computer

`pyproject.toml` names the five packages that we use. `uv.lock` has the exact versions of everything they need, 31 packages with the test tools. `.python-version` names the Python, and uv gets it if it's missing. Commit all three. `uv run meridian` then starts the same thing everywhere, and `uv sync --locked` in CI [fails if the lock file is out of date](https://docs.astral.sh/uv/concepts/projects/sync/).

What may differ is in one class, which reads the environment and checks it (TODO 1):

```python
class Settings(BaseSettings):
    port: int = Field(default=8000, ge=1, le=65535)
    deadline_s: float = Field(default=9, gt=0, lt=PAGE_GIVES_UP_S)
    ollama_model: str | None = None
```

The page gives up after 10 seconds, so a longer deadline is useless. Now nobody can set one by accident:

```text
$ DEADLINE_S=60 uv run meridian
Meridian can't start. DEADLINE_S: Input should be less than 10
```

### 2. One ending, one record (TODO 2)

The envelope starts in a middleware, before FastAPI looks at the request. So a request without a login gets a record too. `end()` lets only the first ending through:

```python
def end(self, outcome: Outcome) -> None:
    if self.ended:
        return
    self.ended = True
    self._measure()
    self._save(RequestRecord(id=self.id, outcome=outcome, …))
```

`Outcome` is a `Literal` with nine values, such as `"done"`, `"too late"` and `"cancelled"`. With a typo, the type check fails, and nobody has to search the log for `"to late"` later.

This is a real record, with a model that needs 15 seconds:

```json
{
  "id": "cec0d579-e073-4a0f-a980-6d4818ea45ad",
  "person": "mia",
  "stage": "model",
  "outcome": "too late",
  "problem": null,
  "ms": { "input": 15, "model": 8986 },
  "total_ms": 9001
}
```

The question isn't in there, and of an error we only keep its kind. [Logs should hold only what you need](../../../../core/12-security-guardrails-prod/lessons/03-pii-redaction-and-zero-downtime-rollouts/tutorial.md).

### 3. Wait, but not forever (TODO 3)

The middleware runs two tasks. `work` is our app. `page` listens, and ends when the page has gone. Then it waits for whatever comes first: one of the two, or the deadline.

```python
await asyncio.wait({work, page}, timeout=self.deadline_s,
                   return_when=asyncio.FIRST_COMPLETED)
```

Why not `asyncio.timeout()`, which looks nicer? It cancels the work, and then waits until the work has really stopped. But code can ignore that, for example with a bare `except:` around a retry. [The Python docs show](https://docs.python.org/3/library/asyncio-task.html) a program that never ends this way. We tried it with a limit of 0.5 seconds, and got the answer after 2.5.

`asyncio.wait()` [doesn't cancel anything](https://docs.python.org/3/library/asyncio-task.html#asyncio.wait). It only comes back in time. So we answer the page first, cancel the work ourselves, and throw away what it may still say. (If the answer is already out, we don't cancel: FastAPI may still be cleaning up.)

### 4. Keep the loop free (TODO 4)

Run the demo once more before you do this step. The envelope works now, and still:

```text
Omar sees:                 22, after 2.8 s
Omar's record says:        3 ms
Mia sees:                  $2,373.00
```

Mia's answer came after 3 seconds, with a deadline of 0.9. And Omar's record has no idea that Omar waited, because our clock only starts when the loop gets to the request.

So a client without `async` gets a thread of its own:

```python
async def __call__(self, question: str) -> object:
    return await asyncio.to_thread(self.ask, question)
```

Before, it was `return self.ask(question)`. It has the same result and passes the type check, and it stops the whole server while it waits.

### 5. Play the slow day again

| | Before | After |
| :--- | :--- | :--- |
| Mia sees | three times nothing | three times "too late" |
| Model calls still running | 3 | 0 |
| Records | none | 3 |
| Omar waits, next to a blocking call | 2.8 s | less than 0.1 s |

The model is still slow. But Mia knows it, you can look it up, and nobody else has to wait.

---

## Common Pitfalls

- **Trusting your own times.** Omar's record said 3 ms, and Omar waited 2.8 seconds. Measure from outside too. In development, [asyncio's debug mode](https://docs.python.org/3/library/asyncio-dev.html#debug-mode) logs every step that blocks the loop for more than 100 ms.
- **Thinking that a thread stops.** `to_thread` frees the loop, but Python can't end the call. It runs on after the deadline. And there aren't many threads: [by default](https://docs.python.org/3/library/concurrent.futures.html#concurrent.futures.ThreadPoolExecutor), as many as your CPUs plus 4, and at most 32. With two CPUs, six stuck calls are enough, and the next one has to wait. So give the client a timeout of its own.
- **Thinking that a cancelled call is free.** We closed the connection. Whether the provider stops too, and what you pay, depends on the provider. Look it up for yours.

---

## Key Takeaway

> **Give every request one deadline and one record, and keep the event loop free to enforce them.**

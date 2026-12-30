# Lab: Bootstrapping Atlas Workspace & Request Envelopes

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4 min · **Kind:** Lab

## Why This Matters

The code from the [last lab](../01-refactoring-chat-spec-to-hybrid-ts/tutorial.md) is correct. So we put it behind a small server, and then the model had a slow day.

Mia asks for a brief. The page gives up. Mia tries again, and again. We played this through with a stand-in for the model that is five times slower than the page's patience:

```text
Mia sees:                   (page gave up), (page gave up),
                            (page gave up), daily limit
model calls still running:  3
records:                    none
briefs written for nobody:  3
```

Mia got nothing, and all three briefs for today are gone. The model kept working for a page that was closed. And when Mia writes to support, there is nothing to look up.

---

## Mental Model

Give each request an **envelope**: one small object that travels with it from start to end.

![Two timelines for a model that needs 50 seconds. Without an envelope, the page gives up at 10 seconds and the server works on for 40 more. With an envelope, the server stops at 9 seconds and tells the page why.](./figures/one-deadline.svg)

It holds three things:

- **An ID.** The answer and the record in the log have the same one.
- **A deadline.** One for the whole request, and earlier than the moment when the page gives up. Then Mia still sees an answer.
- **One ending.** `done`, `too late`, `cancelled`, `daily limit`: every request that reaches our code ends exactly once, and leaves a record.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/01-hybrid-architecture-lab/lessons/02-bootstrapping-atlas-workspace/lab). The server in `src/server.ts` is finished, and it needs no framework. You write the envelope.

```bash
cd starter && npm install
npm test        # 8 of 26 fail
```

### 1. One clock for the whole request

The clock starts when the request arrives. JavaScript has a standard way to tell others to stop, the [`AbortSignal`](https://nodejs.org/docs/latest-v24.x/api/globals.html#class-abortsignal):

```ts
constructor(deadlineMs: number, save: (record: RequestRecord) => void) {
  this.save = save;
  this.timer = setTimeout(() => this.stop("too late"), deadlineMs);
}
stop(why: "too late" | "cancelled") { this.controller.abort(why); }
```

The page gives up after 10 seconds, so `DEADLINE_MS` is 9,000. The server also calls `stop` when the page goes away:

```ts
response.on("close", () => {
  if (!response.writableEnded) envelope.stop("cancelled");
});
```

### 2. Ask to stop, but don't rely on it

The model call gets the signal. `fetch` then closes the connection. But other code may ignore a signal, so `wait` also stops waiting by itself:

```ts
reading = readReply(await envelope.wait(
  deps.askModel(question, readable, envelope.signal)));
```

Inside `wait`, two promises race: the work, and a promise that fails when the signal comes. A test uses a model that never answers, and the request still ends in time.

Closing the connection doesn't prove that the model stopped, or that you don't pay. That depends on the provider, so look it up for yours.

### 3. Who pays for a stopped request?

This is a product decision, so write it down in code:

```ts
const ourFault = envelope.stopped === "too late"
  || (!reading && !envelope.stopped);
if (ourFault) deps.limit.giveBack(person, day);
```

If we are too late, that's our fault, and Mia gets the brief back. If Mia closes the page, it counts. Otherwise someone could start and cancel a thousand model calls a day for free. The price: a lost connection looks like a closed page, so it counts too.

"Too late" can still be free many times in a row. So also limit all model calls of a person, as in [the lesson about rate limits](../../../../core/11-observability-cost-control/lessons/03-rate-limits-caching-and-token-caps/tutorial.md).

### 4. Exactly one record

The deadline can pass while the page is being closed. Then `stop` is called twice, and the signal keeps the first reason. Our own code can also slip: it ends a request, fails while sending the answer, and ends it again. So `end` lets only the first ending through:

```ts
end(outcome: string) {
  if (this.ended) return;
  this.ended = true;
  clearTimeout(this.timer);
  // ... save the record
}
```

This is a real record from the lab, with a model that needs 15 seconds:

```json
{
  "id": "29e7b6d1-e33f-492e-9e60-7b045b39bbaf",
  "person": "mia",
  "stage": "model",
  "outcome": "too late",
  "ms": { "input": 0, "context": 0, "model": 9000 },
  "total_ms": 9001
}
```

One line answers support: the model was slow, not our code. Mia's page shows the same ID. The question isn't in the record, because [logs should hold only what you need](../../../../core/12-security-guardrails-prod/lessons/03-pii-redaction-and-zero-downtime-rollouts/tutorial.md).

### 5. Play the slow day again

| | Without | With an envelope |
| :--- | :--- | :--- |
| Mia sees | three times nothing, then "daily limit" | four times "too late" |
| Model calls still running | 3 | 0 |
| Records | none | 4 |
| Briefs used up | 3 of 3 | 0 of 3 |

The model is still slow. But now Mia knows it, the briefs are safe, and you can see it in the log. [The script for this comparison](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/01-hybrid-architecture-lab/lessons/02-bootstrapping-atlas-workspace/data) is in the repository.

---

## Common Pitfalls

- **A timeout for each call.** Two calls with 8 seconds each can take 16. Start one clock when the request arrives, and give the same signal to everything that waits.
- **Reading the person from the body.** Anyone can write `"person": "omar"` there. The server takes it from the login.
- **Sending error texts to the page.** They can contain addresses or keys. The page gets the ID, and the reason stays in your log.

---

## Key Takeaway

> **Give every request an ID, a deadline and exactly one ending.**

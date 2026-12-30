# Lab: Streaming Tokens, Partial Objects & Tool Status States

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4.5 min · **Kind:** Lab

## Why This Matters

Mia asks Atlas what customers say about delivery. In our example, the model has written the first good sentence after 0.4 seconds, and the whole brief after 1.6. With a slow model, it can take up to 9 seconds.

What does Mia see until then? Nothing. Is Atlas working, or is it broken?

So we show the work while it happens. The obvious way is to pass the model's text on to the page as it comes. In our app, that text looks like this:

```text
{"points": [{"claim": "Late parcels were a maj
```

It's half a JSON object. Nobody has checked the quotes in it. And a reply can still break our rules in its last line. Then we throw all of it away and ask again.

---

## Mental Model

![The model writes JSON, piece by piece. Below, the page shows four whole states: searching, writing with no point, writing with one point, and done.](./figures/whole-states.svg)

Between the model and the page stands our code. It sends **states**. Each one says everything that the page has to show: the step, the documents, and the points so far.

The page doesn't add anything up. It forgets the old state and shows the new one.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/09-ai-native-ux-streaming-ui/lessons/02-streaming-tokens-and-partial-objects/lab).

```bash
cd starter && npm install
npm test          # 26 of 324 fail
npm start         # http://127.0.0.1:4000/login/mia
```

The page is a React app in `web/`. In Next.js, these files would be client components, and the server part would be a route handler. The ideas stay the same.

### 1. One type for the server and the page

```ts
type Running = {
  status: "running";
  step: "search" | "write";
  documents: string[]; // the titles
  text: string;        // only points that code has checked
  attempt: number;     // 2 if the first try didn't work
};
```

The page imports this type from the server. At the end comes the same result that `POST /briefs` always had: `done`, `failed`, `stopped` and so on.

The steps are the status of our tools: "Searching your documents", "Found 5 documents", "Writing". Code knows them for sure, so no model has to describe what it's doing.

The page has one line for the status, and only its words change. With `role="status"`, a screen reader says them. The buttons never disappear, so nobody who uses a keyboard loses their place.

### 2. Show only what is checked (TODO 2)

Each time the model has written a bit more, we look at everything it has written so far:

```ts
const onText = (reply: string, attempt: number) => {
  const text = textOf(finishedPoints(reply, plan.read));
  if (!envelope.stopped && (text !== now.text || attempt !== now.attempt))
    tell(now = { ...now, text, attempt });
};
```

[`finishedPoints`](../../../03-zod-contracts-and-retries/lessons/02-self-healing-parse-retry-loop/tutorial.md) is from module 3. It returns the points that are complete, and whose quotes are really in the documents. So Mia never reads half a claim or an invented quote.

Why the whole text each time, and not just the new point? Because a reply can be rejected as a whole, even if its first points were good. One claim with 13 words is enough, because our contract allows 12. Then the model writes a second reply:

| What happens | The page adds up news | The page replaces states |
| :--- | :--- | :--- |
| First reply: two points | 2 points | 2 points |
| It is rejected | 2 points | 0 points, "Trying again" |
| Second reply: two points | 4 points, two from the rejected reply | 2 points |

With whole states, there is no message such as "please delete the last two". The page can also miss a state, and the next one repairs it.

### 3. The network cuts where it likes (TODO 1)

We send each state as a [server-sent event](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events): a line with `data:` and JSON, and an empty line. The page reads them with `fetch`, because the browser's `EventSource` can't send a POST request.

But a piece from the network isn't an event. It can be half of one, or three at once:

```text
data: {"status":"running","step":"wri
te","text":""}⏎⏎data: {"status":"run
```

So we keep the last line until the rest of it is here:

```ts
const lines = (rest + decoder.decode(value, { stream: true })).split("\n");
rest = lines.pop()!;
for (const line of lines) {
  const data = line.replace(/^data:/, "").trim();
  if (data.startsWith("{")) yield JSON.parse(data);
}
```

On your own computer, code without `rest` often seems to work. `{ stream: true }` does the same for letters: an "ö" has two bytes, and the cut can be between them.

The models stream to us in almost the same format, so our server uses this function too.

### 4. The last state decides (TODO 3)

As soon as the first state is out, so is the HTTP code 200. We can't change it to a 504 any more. So every bad ending has to be a state: "too late", "daily limit", "failed".

One ending can't be sent: the server is gone. Then the stream just stops, and only the page can notice:

```ts
let last: Shown = START;
try {
  const response = await fetch("/briefs", { …, signal });
  …
  for await (const state of eventsIn(response.body)) show(last = state);
} catch {
  if (signal.aborted) return; // Mia has pressed Stop
}
if (last.status === "running")
  show({ status: "stopped", reason: "connection lost", text: last.text });
```

The points stay on the page, because code has checked them. Only the ending is missing.

And if Mia presses Stop or closes the page, `signal` closes the connection. [Our envelope](../../../01-hybrid-architecture-lab/lessons/02-bootstrapping-atlas-workspace/tutorial.md) notices that and stops the model.

### Watch it

`npm run watch` prints what the page shows. The solution prints (shortened):

```text
The first reply isn't good enough
0.0 s  searching
0.0 s  writing, points so far: 0
0.3 s  writing, points so far: 1
…
1.6 s  writing again, points so far: 0
2.0 s  writing again, points so far: 1
…
3.2 s  done, points: 4

The connection breaks
…
0.9 s  writing, points so far: 3
0.9 s  stopped: connection lost
```

The reply is a saved one. It's written as fast as another reply that we recorded from Claude Haiku 5.5. Your model will have other times.

---

## Common Pitfalls

- **A proxy that collects.** Some proxies wait until an answer is complete. Then everything works on your computer, and online the page stays empty until the end. We send [`X-Accel-Buffering: no`](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_buffering) for nginx. Test the stream once where you deploy it.
- **A text that jumps around.** A new point goes to the end, and the finished text is normally the same as the last draft. Only if both replies were bad, we take the better one. If you sort or rewrite at the end, Mia loses the line that they were reading.
- **Leaving it to a library.** The [AI SDK](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data) can read these streams, and its `elementStream` gives you each point when it is complete and fits the schema. That saves you TODO 1. But it doesn't know which quotes are real, so TODO 2 is still your job.

---

## Key Takeaway

> **Send the page the whole state each time, show only the points that code has checked, and let the last state decide.**

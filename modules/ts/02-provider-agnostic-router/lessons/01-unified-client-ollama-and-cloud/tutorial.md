# Lab: Building a Unified Ollama + Cloud Client in TypeScript

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4 min · **Kind:** Lab

## Why This Matters

Atlas Workspace gets its first real model. The quick way to read a reply from Claude is one line:

```ts
const brief = JSON.parse(reply.content[0].text);
```

It works in the first test. Then we fed it four more replies, in the format that Anthropic documents:

| What really happened | What the quick line says |
| :--- | :--- |
| The model thought first, then gave a perfect answer | `"undefined" is not valid JSON` |
| The reply was cut off | `Expected property name or '}' in JSON` |
| It was cut off while still thinking | `"undefined" is not valid JSON` |
| The model declined | `Cannot read properties of undefined` |

A perfect answer got lost. And one message stands for two different problems, so nobody knows what to fix. With OpenAI and Ollama, the same problems look different again.

---

## Mental Model

[The core lesson](../../../../core/02-model-routing-economics/lessons/01-provider-agnostic-interfaces/tutorial.md) gave each provider an **adapter**: code that translates between your words and theirs. In this lab, each adapter is two functions without any network in them. One builds the request, the other reads the reply.

![Three providers, each with its own adapter. All three adapters go through the same tests, and hand over the same kind of reply to one function, callModel.](./figures/one-suite.svg)

That makes them easy to test. For each provider, save one request that you checked against its documentation, and a few replies. Then run **one test suite** over all of them: is the request exactly right, and does every reply come out in our format?

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/02-provider-agnostic-router/lessons/01-unified-client-ollama-and-cloud/lab).

```bash
cd starter && npm install
npm test        # 11 of 41 fail
```

### 1. Write down your own words

```ts
export type End = "complete" | "cut off" | "declined" | "unusable";
export type Reply = {
  text: string; end: End; tokensIn: number; tokensOut: number;
};
```

`unusable` is for everything that we don't know. Providers [may add new values](https://platform.claude.com/docs/en/api/versioning), and a new one must never look like success.

### 2. Translate one provider

This is how the finished adapter for Anthropic reads a reply:

```ts
const ENDS = new Map<string, End>([
  ["end_turn", "complete"],
  ["max_tokens", "cut off"],
  ["model_context_window_exceeded", "cut off"],
  ["refusal", "declined"],
]);

read: (body) => ({
  text: body.content
    .filter((block) => block.type === "text")
    .map((block) => block.text).join(""),
  end: ENDS.get(body.stop_reason) ?? "unusable",
  tokensIn: body.usage.input_tokens,
  tokensOut: body.usage.output_tokens,
}),
```

It looks for text blocks and doesn't count on the first one. You write the other two. Each has a trap of its own:

- **OpenAI:** a declined request still has the status `completed`. The refusal is inside the message. And replies are [stored for at least 30 days](https://developers.openai.com/api/reference/resources/responses/methods/create) unless you send `store: false`.
- **Ollama:** `done: true` doesn't mean that the answer is complete. Look at `done_reason`.

All three requests turn thinking off, because [thinking counts towards the output limit](https://platform.claude.com/docs/en/build-with-claude/thinking/reference/configuration). Not every model allows that, so check it when you choose one.

### 3. Give all of them the same tests

```ts
check("Anthropic", "anthropic", anthropic);
check("OpenAI", "openai", openai);
check("Ollama", "ollama", ollama);
```

`check` first compares the whole request with the saved one. A misspelled field name would pass a looser test, and only the real provider would complain. Then it goes through five to eight saved replies: complete, thinking first, cut off, declined and so on.

For a fourth provider, you write an adapter and a file, and add its name in three places: the `Route` type, the list in `call.ts` and `routes.ts`. The tests need one more line, and the rest of the app doesn't change.

### 4. Ask the next one

```ts
for (const route of routes) {
  if (signal.aborted) break;   // nobody is waiting any more
  const { result, value, reply } = await ask(route, task, signal);
  report({ route, result, /* alert, time and tokens */ });
  if (result === "ok") return value;
}
throw new Error("no model gave a usable answer");
```

A route is a provider, a model and a timeout. Claude Haiku 5.5 gets 5 seconds and GPT-6 Luna gets 3.5. Together that is less than the 9 seconds from the [last lab](../../../01-hybrid-architecture-lab/lessons/02-bootstrapping-atlas-workspace/tutorial.md), and a test makes sure that it stays so.

### 5. See the failure that nobody noticed

We ran the app with [a stand-in server](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/02-provider-agnostic-router/lessons/01-unified-client-ollama-and-cloud/data/wrong-key.ts) that rejects the first key. Mia gets the brief as always. The record knows more:

```json
"attempts": [
  { "route": "anthropic/claude-haiku-5-5",
    "result": "http 401", "alert": true, "ms": 55 },
  { "route": "openai/gpt-6-luna",
    "result": "ok", "alert": false, "ms": 45 }
]
```

`alert` is true for errors that don't go away by waiting: a wrong key, a wrong setting, a retired model or no credit left. Without it, you could pay the second provider for months and never know.

One case stays unclear. A `429` usually means "too fast", but it can also be [a spend cap](https://platform.claude.com/docs/en/api/rate-limits#reaching-your-spend-cap). So also alert when `429` goes on for longer than a few minutes.

---

## Common Pitfalls

- **Retries inside retries.** The official SDKs are fine inside an adapter, but [Anthropic's](https://platform.claude.com/docs/en/api/errors) and [OpenAI's](https://github.com/openai/openai-node#retries) both retry twice by themselves. Two routes then make up to six requests. Set `maxRetries: 0` and keep one loop.
- **A local model with a cloud behind it.** People choose a local model so that documents stay on their computer. A silent fallback to the cloud breaks that. In this lab, `OLLAMA_MODEL` switches the cloud routes off, and names of Ollama's own cloud models are refused.
- **Trusting saved replies forever.** They show that your code fits the format of the day you saved them. Make one real call to each provider before a release.

---

## Key Takeaway

> **Write one test suite for your own format, and make every provider pass it.**

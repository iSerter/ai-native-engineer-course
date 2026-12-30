# Lab: 429 Backoff, Fallback Providers & Per-User Token Caps

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4 min · **Kind:** Lab

## Why This Matters

Atlas has a limit: on the free plan, three briefs a day. A report counts as one brief. The traces of the last lab show what they really use:

```text
one brief       1,937 tokens
one report     12,683 tokens
```

A report uses as much as six briefs. So somebody with three reports uses six times as much as somebody with three briefs, and our limit doesn't see it. It also lives in memory, so every restart sets it back to zero.

And there's a second problem. When many people ask at the same moment, the provider answers some of them with `429`: too fast. Atlas asks the other provider then. But if there is only one, or if both are busy, the person gets an error.

---

## Mental Model

![40 questions at the same moment. If nobody waits, 10 get an answer. If everybody waits exactly one second, 30 do. With a random part, all 40 do.](./figures/rush.svg)

[The core lesson](../../../../core/11-observability-cost-control/lessons/03-rate-limits-caching-and-token-caps/tutorial.md) explained three tools. In Atlas, each one answers a different question:

- **The pause:** when can we ask again?
- **The limit:** has this person something left for today?
- **The cache:** do we have to ask at all?

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/11-otel-tracing-and-budgets-ts/lessons/02-backoff-caching-and-user-budgets/lab). You need no key.

```bash
cd starter && npm install
npm test             # 17 of 490 fail
npm run rush         # 40 questions at the same moment
```

The rush goes through our real `callModel()`. Only the provider is a small server in the same process. It takes ten requests at once, and ten more in every second.

### 1. Wait, but not all together (TODO 1)

With a `429`, the provider often says how long to wait: `retry-after: 1`. That's one second for everybody who was refused in this moment. So they all come back in the same moment, and most of them are refused again.

```ts
const spread = 1_000 * 2 ** (nth - 1);
const pause = (waitMs ?? spread) + Math.random() * spread;
return pause + ANSWER_MS <= leftMs ? pause : null;
```

The random part comes **on top**. The number of the provider is the least we have to wait, and [earlier retries might fail](https://platform.claude.com/docs/en/api/rate-limits). With OpenAI, each refused request [can count toward the limit too](https://developers.openai.com/api/docs/guides/rate-limits).

```text
nobody waits                        10 of 40 answered
everybody waits exactly 1 second    30 of 40 answered
everybody waits 1 second, and a bit 40 of 40 answered
```

The last person waited about five seconds. That's long, but it's an answer.

When is it better **not** to wait? Then `pauseFor()` returns `null`, and Atlas asks the other provider:

- **There's no time left.** After the pause, the model still needs up to three seconds. If a provider wants 30 seconds, nobody waits for it.
- **We have waited twice.** The limit is full, and a third pause won't change much.
- **Waiting can't help.** A `429` can also mean that the money for this month is used up. Both providers [name the reason](https://developers.openai.com/api/docs/guides/rate-limits) in the error, and our `call.ts` looks for these names.

Why do we wait at all, if there's another provider? Because a rush would then simply move there, and hit the next limit.

### 2. Count tokens, not requests (TODO 2)

We know what a report has used only when it's finished. But by then, somebody could have ordered ten more.

![Before the work, a report reserves 20,000 tokens. Afterwards, the real 12,683 count, and the rest is given back.](./figures/reserve.svg)

So we reserve first, and count the real number later. The free plan has 50,000 tokens a day. That's enough for three reports one after the other, as before, or for about 25 briefs.

Looking and counting has to be **one** statement. With two, twenty requests at the same moment would all see the old number:

```ts
const taken = await db.insert(usage)
  .values({ person: person.id, day, tokens: size })
  .onConflictDoUpdate({
    target: [usage.person, usage.day],
    set: { tokens: sql`${usage.tokens} + ${size}` },
    setWhere: sql`${usage.tokens} + ${size} <= ${most}`,
  })
  .returning({ tokens: usage.tokens });
return taken.length > 0;
```

If there isn't enough left, the statement changes no row, and returns none.

- **If it was our fault, nothing counts.** If a report fails or takes too long, the person gets everything back.
- **Rejected replies count, and refusals don't.** A `429` has cost no tokens.
- **A report can have several runs.** It stops while Atlas waits for an answer, and it begins again after a crash. So the row of the report adds up the tokens of all runs that came to an end.
- **The task assistant reserves before every step.** Each step sends the whole conversation again, so a long run can use a lot.

Without a key, Atlas only estimates the tokens, because nobody counted them for the saved replies.

### 3. Use an answer again (TODO 3)

On Monday, three people of the same team ask the same question. Can they get the same answer?

It's tempting to use the old answer for **similar** questions too. We compared 16 pairs of questions with the small model of our search. 1 would mean the same:

```text
0.97  How many parcels were late in November?
      How many parcels were not late in November?

0.80  Which delivery company do we use?
      Who delivers our parcels?
```

The first pair needs two different answers, and it's the more similar one. So no threshold works here. A larger model may do better, but you would have to measure it. We take only the same question:

```ts
const words = question.toLowerCase().split(/\s+/).filter(Boolean).join(" ");
const all = [day, person.team, words, models, version,
  read.map(({ id, title, text }) => [id, title, text])];
return createHash("sha256").update(JSON.stringify(all)).digest("hex");
```

The key has **everything that the answer depends on**. If somebody changes a document, or we change the model or the prompt, the key is a new one, and the old answer is never found. Nobody has to delete anything in the right moment. The day is in the key too, so a bad answer is gone tomorrow.

The search still runs each time. It has to, because we need the documents for the key. It also makes sure that people get only answers from documents that they're allowed to read.

We keep only good replies. If a quote wasn't in the text, or the reply was cut off, the next person gets a new try. And the cache only helps once the first answer is saved: three people who ask in the same second still cost three calls.

---

## Common Pitfalls

- **Two layers that try again.** The official SDKs of the providers retry by themselves. [OpenAI's example](https://developers.openai.com/api/docs/guides/rate-limits): three attempts of yours, with two retries of the SDK each, can send nine requests. Turn one of them off. Atlas uses `fetch`, so it has only its own.
- **Reserving too much, or too little.** We reserve 20,000 tokens for a report. With 15,000 left, nobody can order one, although it would probably fit. With a smaller number, some people would go over their limit. Our 20,000 is a first guess, because we have measured only one report. Look at your own traces, and take a number that most reports stay below.
- **Trusting this limit with your money.** What fails is free for the person, but not for you. If every report fails, nobody reaches a limit. So set a spend limit at the provider too.

---

## Key Takeaway

> **After a 429, wait as long as you're told plus a random part, count tokens and not requests, and reuse an answer only for the same question and the same documents.**

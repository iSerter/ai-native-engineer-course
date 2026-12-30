# Lab: say what was wrong, once

You turn a failed check into a useful second attempt, and you save the good points of a reply that never gets there. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer. The tests need no API key and no model.

`starter/` is the solution of the last lab with these changes:

- The contract has a new rule: a claim has at most 12 words. The saved replies are new, and they follow it.
- `callModel` remembers the problems of the last reply, and the record of a brief has them too.
- If no reply is good, `src/brief.ts` asks your `finishedPoints` what can be saved. Such a brief says `"partial": true`, and it counts towards the daily limit.
- All attempts together get 8.5 seconds, so that there is time left for that.

```bash
cd starter
npm install
npm test       # 15 of 85 tests fail
```

## Steps

1. `src/rules.ts`, **TODO 1:** say what is wrong with a reply.
2. `src/llm/call.ts`, **TODO 2:** give the problems to the next attempt.
3. `src/llm/next.ts`, **TODO 3:** ask the same model again, once.
4. `src/partial.ts`, **TODO 4:** find the finished points in any piece of a reply.

The tests have the same numbers.

```bash
npm test             # all 85 pass
npm run typecheck
npm run stream       # plays a recorded reply again, at its real speed
```

Before TODO 4, `npm run stream` only shows when the reply is complete. After it, you see each point as soon as you can trust it.

Compare with `solution/` when you're done. One thing it doesn't handle: if the second reply finds nothing, the app believes it, even if the first one had a good point. That didn't happen in our 26 repairs.

## With a real model (optional)

As in the last labs: copy `.env.example` to `.env`, fill in what you have, and run `npm start`. Look for `"rejected"` in the record of a brief, and at the `problems` behind it. We haven't tried the lab against the real services.

# Lab: create it once

You make an action safe to repeat. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer. The tests need no API key and no model.

`starter/` is the solution of the last lab with a new feature: a person can press "Create" on a draft, and the task goes to the team's tracker. Already there:

- `src/tracker-service.ts`: a small stand-in for the other company's service. It can lose answers.
- `src/drafts.ts`: keeps the drafts of every person.
- `POST /drafts/<id>/confirm` in `src/server.ts`: what the button calls.

```bash
cd starter
npm install
npm test       # 14 of 132 tests fail
```

## Steps

1. `src/tools/workspace.ts`, **TODO 1:** tell the model what to do when the tracker is silent.
2. `src/tracker.ts`, **TODO 2:** ask again, with a time limit and the same key.
3. `src/confirm.ts`, **TODO 3:** one draft, one task.

The tests have the same numbers. Two of them need more than one TODO.

```bash
npm test             # all 132 pass
npm run typecheck
```

Compare with `solution/` when you're done.

## Try it

The tracker creates the first task, but its answer gets lost:

```bash
LOSE_ANSWERS=1 npm start
```

In a second terminal:

```bash
curl -s http://127.0.0.1:4000/tasks -H "authorization: Bearer demo-mia" \
  -d '{"request":"Read our documents and draft every task that is worth doing."}'

# with the ID of a draft from the answer, twice
curl -s -X POST http://127.0.0.1:4000/drafts/THE-ID/confirm \
  -H "authorization: Bearer demo-mia"
```

In the starter, the first click hangs. Stop it with Ctrl+C and click again. The first terminal now shows two tasks, AT-3 and AT-4. In the solution, the first click takes two seconds, and both clicks give you AT-3.

## With a real model (optional)

As in the last labs: copy `.env.example` to `.env`, fill in what you have, and run `npm start`. The tracker stays the stand-in.

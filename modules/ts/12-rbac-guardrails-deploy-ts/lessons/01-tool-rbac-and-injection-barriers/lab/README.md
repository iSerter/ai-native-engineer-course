# Lab: roles, ways out and approved tools for Atlas

The company behind our task tracker changes the text of a tool, and now this tool asks for our documents. In this lab, Atlas learns to stop that in code. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer, and about 3 GB of free memory for the tests. You need no API key and no model.

`starter/` is the solution of the last lab. New in it:

- `src/rights.ts`: which role may do what. Ben is new in the team, and a trainee.
- `src/tools/tracker-tools.ts`: our model can use the search of the tracker now. That tool belongs to another company.
- `approved/tracker.json` and `src/tools/approved.ts`: the text of that tool, as we have read and approved it.
- `src/tools/registry.ts`: each tool says if its result is `private`, and if it `sends` something out.
- `src/confirm.ts`: a new task takes only its title and the ID of its document to the tracker, and no longer the quote.
- `demo/obedient.ts`: plays a model that does everything it reads. `demo/attack.ts` lets it work, and shows what the other company got. That's `npm run attack`.
- `demo/tools.ts`: compares the approved text with what the tracker offers now. That's `npm run tools`.

```bash
cd starter
npm install
npm test           # 11 of 508 tests fail
npm run attack     # a private document leaves the house
```

## Steps

1. **TODO 1:** ask what the person may do. In `src/rights.ts`, `may()`.
2. **TODO 2:** close the way out. In `src/tools/registry.ts`, two places in `runOne()`.
3. **TODO 3:** use only what is still the same. In `src/tools/approved.ts`, `stillApproved()`.

The tests have the same numbers.

```bash
npm test             # all 508 pass
npm run attack       # the other company gets nothing
npm run typecheck
```

Compare with `solution/` when you're done.

## Try it yourself

- Run `POISON=1 npm run tools`. It shows the old and the new text of the tool. Would you have seen the difference in a long list?
- In `approved/tracker.json`, change one word of the description, and run `npm run attack` again. Which tools does the model still get?
- Give Ben the role `member` in `src/data.ts`, and run `npm run attack`. What changes in the last part?

# Before a new version of Atlas goes out

Go through this list for every release. Each line says how you can check it.

**Before**

- [ ] All tests pass: `npm test`.
- [ ] The eval gate is green, if a prompt or a model has changed: `npm run gate`.
- [ ] The migrations only add something. `test/release.test.ts` checks this. Remove an old column in a later release. A new index on a big table stops all writing while it's built, unless you use `CREATE INDEX CONCURRENTLY`.
- [ ] The tools of other companies are still the ones that we have approved: `npm run tools`.
- [ ] Keys and secrets come from the environment, and none of them is in the repo or in a prompt.
- [ ] There's a spend limit at the provider.
- [ ] We know how to go back, and we have tried it once: the old version of the code, and the percent of the new prompt set to 0.

**While it runs**

- [ ] The platform sends `SIGTERM`, and waits longer than `leave()` needs: 5 seconds of notice, up to 20 seconds for the last answers, and 3 for the traces.
- [ ] The 5 seconds are longer than the balancer needs to notice: the time between two looks, times the number of failures it wants to see.
- [ ] The balancer asks `/ready`. Only a process that doesn't answer `/health` is restarted.
- [ ] A new copy says "ready" before an old one leaves.

**After**

- [ ] The new prompt starts with a few percent of the people.
- [ ] We compare both versions in the records (`npm run compare`), and read some of the new briefs.
- [ ] If something goes wrong, set the percent to 0: `UPDATE settings SET value = 0 WHERE name = 'brief-next'`.
- [ ] The planted customer is in no log. Search for the rare words in your log tool too, not only in the tests.

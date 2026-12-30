# Lab: PII Log Scrubbing, Monitoring & Zero-Downtime Rollout

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4 min · **Kind:** Lab

## Why This Matters

It's Tuesday, eleven o'clock, and a new version of Atlas is ready. Two copies are running, and we replace them one after the other. Twelve people keep asking questions in the meantime:

```text
stopped at once   10 of 64 got no answer
```

In the same hour, another server answers us with a text and not with JSON. Our log says:

```text
Unexpected token 'D', "Dear Quent"... is not valid JSON
```

Quentin is a customer. Nobody wrote code that logs names. Node.js did it for us, in the message of an error.

This is the last lab of the course. Atlas works, and now we make sure that a normal Tuesday doesn't break it.

---

## Mental Model

![Three small doors. From an error, the log gets its kind, its code and its place. From a copy that leaves, everybody still gets their answer. From a new prompt, only a few people get it first.](./figures/doors.svg)

[The core lesson](../../../../core/12-security-guardrails-prod/lessons/03-pii-redaction-and-zero-downtime-rollouts/tutorial.md) asks how far things can reach. In Atlas, that becomes three rules:

- **An error** tells us where it happened, and not what it says.
- **A copy** finishes its work before it goes.
- **A new prompt** starts with a few people.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/12-rbac-guardrails-deploy-ts/lessons/02-pii-redaction-and-prod-ship/lab). You need no key.

```bash
cd starter && npm install
npm test             # 11 of 526 fail
npm run release      # a release, and an error with a name in it
```

### 1. Where it happened, and not what it says (TODO 1)

The records of Atlas have no questions and no documents in them. But when something breaks, we wrote down `error.message`, and we don't know what's in there:

- `JSON.parse()` quotes the text that it couldn't read.
- The MCP SDK puts the whole error page of the other server into its message.
- A failed query lists its values.

We had this wrong ourselves. Since module 4, one of our tests even demanded that a password in an error message is in our record, so that "our own record says why".

A pattern for emails and phone numbers doesn't help here: "Dear Quent" fits none. So we don't clean the message. We leave it out, and write down what we need to find the bug:

```ts
export function reasonOf(error: unknown): string {
  if (error instanceof Known) return error.message;
  if (!(error instanceof Error)) return "unknown error";
  const code = codeOf(error), place = placeOf(error);
  return `${error.constructor.name}${code ? ` ${code}` : ""}`
    + `${place ? ` in ${place}` : ""}`;
}
```

```text
before   Unexpected token 'D', "Dear Quent"... is not valid JSON
after    SyntaxError in demo/release.ts:97
```

The place is the first line of our own code in the stack. For us, it's worth more than the message, because we can open that line.

`Known` is for errors whose text we have written ourselves, such as `mail: 503`. Nothing from outside goes into it.

**How do you know that it works everywhere?** Plant a customer who exists nowhere else: Quentin Zyx, 77 Nowhere Crescent. The test asks about Quentin, and lets the model, the search and the queue fail with six different errors that repeat the name. Then it does everything once more without errors: a brief, a task, and a report that goes out as a mail. At the end, it searches each record, each line on the console, and each column of each table.

The records and the console must be clean. The database can't be, because people want to see their briefs again. But we want to know where the name is:

```ts
const MAY_HAVE_TEXT = [
  "brief_versions.points", "briefs.question", "briefs.result",
  "checkpoint_blobs.blob", "checkpoint_writes.blob",
  "drafts.title", "readings.reading",
  "reports.asks", "reports.request", "reports.result",
];
assert.deepEqual([...found].sort(), MAY_HAVE_TEXT);
```

That's ten columns, and not only the two with the question. Everything that we make from a question can repeat it: the brief, the cache, the task, and the saved steps of a report that waits for an answer. On the day when Quentin asks you to delete everything, you need this list. And if somebody adds a table with another copy, the test fails.

The first version of this test missed a leak, because it used a fake mail service. The real one of the lab runs in the same terminal as Atlas, and printed the subject of each mail. The tracker did the same with the title of each task. Now both print an ID, and the test uses the real ones.

### 2. Finish the work, then go (TODO 2)

A release ends the old process with a signal, `SIGTERM`. If the process simply stops, everybody who is waiting gets nothing. So `leave()` does five things, and the order matters:

![First, /ready says no. Then the copy waits for the balancer, and still answers. Then it takes no new connections. Then the last answers go out. Then it ends.](./figures/leave.svg)

```ts
gate.open = false;      // GET /ready says 503 from now on
stop.abort();           // the workers hand their reports back
await sleep(noticeMs);  // we still answer everything
const closed = servers.map((server) =>
  new Promise((done) => server.close(done)));
await within(lastMs, Promise.all([...closed, ...workers]))
  .catch(() => {});
```

The surprising part is the pause. The balancer looks at `/ready` only every few seconds, and until then it still sends us requests. Kubernetes stops a process and takes it off the list [at the same time](https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/), so there's a gap too.

- **Reports take longer than a release may wait.** So the worker stops in the middle, and puts the report back into the queue. All finished steps are saved, and the next copy goes on from there. If the new version has other prompts for its reports, the report begins again, and asks the person again before it sends a mail.
- **A step that we stop isn't finished.** Atlas makes the best of a failure: if it can't look something up, the report says so and goes on. That's right when a provider is down. But our first version did the same when the copy was leaving. With a slow database, it saved "we could not look this up" as a finished step, and the next copy believed it. So `src/report.ts` now asks why a step has failed, and saves nothing if we're leaving.
- **There's a limit.** By default, Kubernetes ends a process [30 seconds after the signal](https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/), ready or not. We use 5 seconds of notice, and at most 20 for the last answers. Check what your balancer needs: if it looks every 5 seconds and wants to see 2 failures, the notice has to be longer than 10 seconds.
- **`/ready` isn't `/health`.** `/ready` also asks the database. If the answer is no, the balancer sends the requests to another copy. `/health` only says that the process runs. If it asked the database too, one short break there would restart every copy at once.

```text
stopped at once   10 of 64 got no answer
leave() first      0 of 84 got no answer
```

(The second line has more questions because leaving takes a little longer.)

While both versions run, they share one database. So a migration may add something, but it can't rename or remove what the old copy still uses. A test reads our migrations, and complains about every statement that isn't on a short list of safe ones. You remove the old column in a later release.

### 3. A few people first (TODO 3)

The new version also brings a new prompt. [Our eval gate](../../../10-ci-eval-harness-ts/lessons/02-github-actions-eval-gate/tutorial.md) has 30 questions, and real people have more. So the prompt starts with 5% of them. Each person gets a place from 0 to 99:

```ts
export function placeOf(rollout: string, person: Pick<Person, "id">) {
  return createHash("sha256").update(`${rollout}:${person.id}`)
    .digest().readUInt32BE() % 100;
}
```

If the place is below the percent, the person gets the new prompt.

- **The same person always has the same place.** Mia doesn't get the new prompt for one question and the old one for the next.
- **The name of the rollout is in the hash.** Otherwise the same people would test everything first.
- **The percent is a number in the database.** Atlas reads it for every question. So going back needs no release, only `UPDATE settings SET value = 0 WHERE name = 'brief-next'`. In the lab, use `npm run percent 0` while Atlas is stopped, because its small database lives inside its process.
- **The version is in the key of the cache.** That was a good decision in [module 11](../../../11-otel-tracing-and-budgets-ts/lessons/02-backoff-caching-and-user-budgets/tutorial.md): the two prompts can't get each other's answers.

With 2,000 people, 106 are in at 5%, and 517 at 25%. The first 106 are still among them.

Each record has the version of its prompt. So `npm run compare` can put both side by side: how many briefs, how many failures, and how long they took. Answers from the cache don't count for the time. That shows whether something is broken. Whether the new briefs are really better, only [a judge](../../../10-ci-eval-harness-ts/lessons/01-deterministic-and-judge-eval-suite/tutorial.md) or a person can say.

The lab also has a [checklist](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/12-rbac-guardrails-deploy-ts/lessons/02-pii-redaction-and-prod-ship/lab/solution/deploy/checklist.md) for the whole release.

---

## Common Pitfalls

- **A signal that never arrives.** If a shell script starts Atlas in a container, the signal goes to the shell, and not to Node. We tried it: `/ready` still said yes, and the process went on. Start `node` directly, or with `exec node` in the script. Then send `SIGTERM` to a running copy, and look at `/ready`.
- **Requests that are longer than the wait.** Drafting tasks can take up to a minute in Atlas, and we wait 20 seconds. The few people who are in the middle of it get an error, and have to ask again. If that happens often, wait longer, or put this work into the queue like the reports.
- **Forgetting the other logs.** The balancer, the database and the model provider write logs too. Our test can't see them. Search them for your planted customer as well.

---

## Key Takeaway

> **Write down where an error happened and not what it says, let every copy finish its work before it goes, and give a new prompt to a few people first.**

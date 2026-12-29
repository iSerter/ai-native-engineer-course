# Treating Prompts as Versioned Code Assets

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

The refund service reads its prompt from a dashboard, so that anyone on the team can improve it. On Friday afternoon someone opens it, picks a cheaper model from the menu and saves.

On Monday there are too many refunds. The first thing everyone does is compare the prompt with an old copy. It is the same, word for word.

We replayed that Friday with the 80 test messages from [the routing lesson](../../../02-model-routing-economics/lessons/02-tiered-model-routing/tutorial.md), which we had already sent to two models with one prompt:

| 80 messages, same prompt | Refunds paid | Refunds that were wrong |
| :--- | ---: | ---: |
| Before Friday, `gemma4:12b-it-qat` | 18 | 1 |
| After Friday, `granite4:3b` | 31 | 16 |

By Monday the team has three questions. What changed? Which refunds came from it? How do we go back? The dashboard shows what the settings are now, so it can't answer any of them.

---

## Mental Model

A prompt is part of your program. Changing it changes what the service does, just as changing an `if` does. But the text is only one of the things that shape a reply:

- the **prompt**
- the **schema** the reply must fit
- the **route**: which model, with which settings

Change any one of them and you have a different program. So keep them together, change them together, and give the set one **version**. Then write that version next to every reply it produces.

![Three files, prompt.md, schema.json and route.yaml, make one release with the version 1bafc04f. Every saved reply carries that version.](./figures/release.svg)

---

## Worked Example

### 1. Put the files in the repository

```text
refund_reason/
  prompt.md        what we ask
  schema.json      the shape of the reply
  route.yaml       the model and its settings
```

Now git answers the first question. It knows what changed, when, and who changed it. Friday's change would have looked like this:

```diff
 adapter: ollama
-model: gemma4:12b-it-qat
+model: granite4:3b
 thinking: false
 temperature: 0
 seed: 0
 window: 4096
 max_output: 50
```

### 2. Let code work out the version

Until now our records said `refund_reason@3`, a number that a person has to remember to change. Someone will forget. Use a hash of the three files instead, worked out when the service starts:

```text
files   = read the three files, sorted by name
version = first 8 characters of sha256(every name and its contents)
save (version, files) in the releases table, if it is new
```

The `releases` table is there because you can't turn a hash back into files. Months later, it tells you exactly what `ebc032aa` was.

| | Version |
| :--- | :--- |
| Before Friday | `1bafc04f` |
| After Friday | `ebc032aa` |

One changed line, in a file that isn't the prompt, gives a new version.

### 3. Save the version with every reply

Add a `version` column to the table that stores what the model said. On Monday, one query shows that something is different:

```sql
SELECT version, COUNT(*) AS messages, SUM(refunded) AS refunds
FROM readings
GROUP BY version
ORDER BY refunds;
```

| version | messages | refunds |
| :--- | ---: | ---: |
| `1bafc04f` | 80 | 18 |
| `ebc032aa` | 80 | 31 |

A second one answers the second question. It lists the 31 refunds that somebody should look at again:

```sql
SELECT order_id
FROM readings
WHERE version = 'ebc032aa' AND refunded = 1;
```

Without that column, somebody has to check every refund.

If a release has a second route to fall back on, save which one answered too. Otherwise one version hides two models.

### 4. Check a change before it goes live

Files in a repository can be tested. When a pull request touches `refund_reason/`, send the labelled messages through both versions and put the counts in the review:

| | Live now | This change |
| :--- | ---: | ---: |
| Right reason, with a real quote, of 80 | 72 | 47 |
| Wrong refunds | 1 | 16 |

Nobody merges that. Friday's change ends as a closed pull request.

If a bad change gets through anyway, you also have the answer to the third question. Going back is a normal deploy of the previous commit, and it brings back the prompt, the schema and the model together.

You can [run the replay](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/03-structured-outputs-prompts/lessons/01-prompts-as-versioned-code/data) from saved replies, without a model.

### Do you have to give up the dashboard?

No, if it does the same four jobs: it keeps the history, versions the model and schema with the text, tests before it saves, and tells you which version made each reply. Files in your repository get most of that for free, and they don't depend on someone else's product. OpenAI [shut down its own saved prompts](https://developers.openai.com/api/docs/deprecations.md) on 30 November 2026, and now advises keeping prompts [in your application code](https://developers.openai.com/api/docs/guides/prompting.md).

---

## Common Pitfalls

- **Versioning only the text.** That is this lesson's Friday. The model and its settings change the replies too.
- **Using a model name that moves.** Some names point to whatever is newest, so the model can change while your files don't. Use a name that is [fixed to one version](https://platform.claude.com/docs/en/about-claude/models/model-ids-and-versions). An open model on your own server can be downloaded again under the same name, so note its digest.
- **Putting customer data in the prompt file.** The file is the part that stays the same. The order and the message go in when the request is made.
- **Expecting the same version to give the same reply.** A version tells you what you asked and whom. The model can still answer differently twice.

---

## Key Takeaway

> **Ship a prompt like code, and stamp every reply with its version.**

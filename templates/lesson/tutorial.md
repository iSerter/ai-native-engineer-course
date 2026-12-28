# Sample Lesson: Deterministic Wrappers Around LLMs

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

Calling an LLM directly from an API handler feels fast in a prototype—until malformed outputs, latency spikes, or prompt drift break production workflows. Treating probabilistic models as components inside **deterministic software boundaries** is the core habit of an AI-Native Engineer.

---

## Mental Model

Every reliable AI request follows a deterministic envelope around one bounded probabilistic step:

```text
[Deterministic Input] ──▶ [Context Assembly] ──▶ [Probabilistic LLM] ──▶ [Schema Validation] ──▶ [Deterministic Action]
```

| Layer | Responsibility | Color Token |
| :--- | :--- | :--- |
| **Deterministic Code** | Routing, validation, permissions, state persistence | Blue, solid outline (`--ane-deterministic`) |
| **Probabilistic Step** | Classification, synthesis, structured extraction | Violet, dashed outline (`--ane-probabilistic`) |
| **Context & Retrieval** | Hybrid search, deduplication, token budgeting | Teal (`--ane-context`) |
| **Action / Tool Layer** | Idempotent tool calls, MCP, sandboxed writes | Amber (`--ane-action`) |
| **Guardrails & Evals** | Retries, rate-limit backoff, injection checks | Red (`--ane-guardrail`) |

---

## Worked Example

Instead of asking a model to "handle a support ticket and refund the user", decompose the workflow:

1. **Deterministic:** Load order record and refund eligibility policy from SQL.
2. **Probabilistic:** Classify intent and extract structured `{ reason, sentiment, confidence }`.
3. **Deterministic Validation:** Validate output against a strict schema; retry once with error feedback on mismatch.
4. **Deterministic Action:** Execute refund only if `policy.eligible && confidence >= 0.85`; otherwise route to human review.

---

## Common Pitfalls

- Letting the LLM enforce business rules or RBAC inside a system prompt instead of in code.
- Passing raw unbounded conversation history or database blobs into the prompt without a token budget.
- Returning free-form markdown when downstream code actually expects typed JSON.

---

## Key Takeaway

> **Wrap every probabilistic model call inside deterministic contracts, bounded state, and verifiable actions.**

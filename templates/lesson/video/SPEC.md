# Video Production Spec — Sample Lesson: Deterministic Wrappers Around LLMs

- **Target Runtime:** 15 s (starter template; real lessons target 60–300 s)
- **Canvas:** 1920×1080 @ 30 fps (`16:9`)
- **Visual System:** AI-Native Engineer dark slate (`#0B1020`) with semantic accents:
  - Deterministic Code / Schemas: `#34D399`
  - Probabilistic LLM: `#818CF8`
  - Tools / Actions: `#FBBF24`
  - Context / Retrieval: `#38BDF8`
  - Guardrails / Evals: `#FB7185`
- **Typography (HyperFrames Bundled):** `Outfit` (display), `Inter` (body), `JetBrains Mono` (code & metadata)

## Explainer Design Rules

1. **Ground it first:** Start with a real engineering failure or concrete question the viewer recognizes before introducing any diagram.
2. **One diagram that grows:** Reveal architecture components one beat at a time—never drop a finished diagram on screen at once.
3. **Worked example spine:** Follow one concrete request from input to verified action.
4. **End on one clear idea:** Close with a single memorable engineering principle inside the 80% title-safe box.

## Shot Sheet

| Scene ID | File | Window (s) | Visual Action |
| :--- | :--- | :--- | :--- |
| `scene-hook` | `compositions/01-hook.html` | `0.0 – 5.0` | Track eyebrow badge, lesson title reveal, grounded problem subtitle |
| `scene-concept` | `compositions/02-concept.html` | `5.0 – 11.0` | Progressive 3-stage pipeline growing left-to-right (Typed Input → Bounded LLM → Schema Gate) |
| `scene-takeaway` | `compositions/03-takeaway.html` | `11.0 – 15.0` | Single-line closing thesis with accent underline |

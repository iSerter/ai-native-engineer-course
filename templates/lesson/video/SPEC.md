# Video Production Spec — Sample Lesson: Deterministic Wrappers Around LLMs

- **Target Runtime:** 20 s (starter template; real lessons target 60–300 s)
- **Canvas:** 1920×1080 @ 30 fps (`16:9`), white, with a dark closing scene (`data-theme="ink"`)
- **Visual Rule:** solid outlines are deterministic, dashed outlines are probabilistic. Colours come from `assets/styles/tokens.css`:
  - Deterministic code and schemas: blue `#009CE0`
  - Probabilistic model: violet `#8B5CF6`, dashed
  - Tools and actions: amber `#F08C00`
  - Context and retrieval: teal `#12A594`
  - Guardrails and evals: red `#E5484D`
- **Typography (HyperFrames Bundled):** `Inter` for everything, `JetBrains Mono` for code
- **Banned:** background grids, glows, gradients, rows of cards, uppercase monospace labels
- **Sound:** none in the template; add narration, music and effects per lesson

## Explainer Design Rules

1. **Ground it first:** Start with a real engineering failure or concrete question the viewer recognizes before introducing any diagram.
2. **One diagram that grows:** Reveal architecture components one beat at a time—never drop a finished diagram on screen at once.
3. **Worked example spine:** Follow one concrete request from input to verified action.
4. **End on one clear idea:** Close with a single memorable engineering principle inside the 80% title-safe box.

## Shot Sheet

| Scene ID | File | Window (s) | Visual Action |
| :--- | :--- | :--- | :--- |
| `scene-hook` | `compositions/01-hook.html` | `0.0 – 5.0` | Title on the left; the dashed model circle drifts on the right, held by nothing. It then slides to the exact spot where the next scene starts |
| `scene-concept` | `compositions/02-concept.html` | `5.0 – 15.0` | One diagram grows: a request arrives, the model fans into many possible answers, a solid frame of code draws around it, four answers stop, one leaves through the gate and triggers the action |
| `scene-takeaway` | `compositions/03-takeaway.html` | `15.0 – 20.0` | Dark closing thesis; the frame closes around the circle to form the course mark |

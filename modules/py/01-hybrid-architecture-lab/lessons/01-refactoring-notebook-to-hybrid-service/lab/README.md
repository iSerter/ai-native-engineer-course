# Lab: from a notebook to a service

You turn a notebook that lets a model add up orders into the first version of **Meridian Agent Service**. Read the lesson's [tutorial](../tutorial.md) first.

**You need** [uv](https://docs.astral.sh/uv/getting-started/installation/). It gets Python 3.12 or newer for you if you don't have it. No API key, and no model.

```bash
cd starter
uv sync
uv run pytest        # 25 of 34 tests fail. That's your job.
```

`notebook/prototype.ipynb` is version 0, with its output. You can read it on GitHub or in your editor. To run it:

```bash
uv run --with jupyterlab jupyter lab notebook/prototype.ipynb
```

## Steps

Work through the `TODO`s in this order. The tests have the same numbers, so `uv run pytest -k test_1` runs those of step 1.

1. `src/meridian/query.py`, **TODO 1:** refuse a query that asks for the reasons of lamps that never came back.
2. `src/meridian/answer.py`, **TODO 2:** `may_see` says who may ask for what.
3. `src/meridian/numbers.py`, **TODO 3:** `belongs` finds the orders for a query, and `numbers_for` groups them and makes the numbers.
4. `src/meridian/answer.py`, **TODO 4:** `answer` puts it together: ask the model, check its reply, check the rights, count.

Then delete the `notebook` folder.

```bash
uv run pytest        # all 34 pass
uv run mypy
```

Compare with `solution/` when you're done.

## Try it

```bash
uv run meridian
```

In a second terminal:

```bash
curl http://127.0.0.1:8000/answers \
  -H "authorization: Bearer demo-mia" -H "content-type: application/json" \
  -d '{"question": "Why do customers send the Grove back?"}'
```

`demo-omar` is somebody from management. FastAPI also makes a page to try things out: <http://127.0.0.1:8000/docs>. The questions with a saved reply are in `replies/queries.json`. All others get "The model doesn't answer right now".

## With a real model (optional)

The saved replies came from Claude Haiku 5.5. To use a local model, install [Ollama](https://ollama.com), get a model that supports structured outputs, and name it:

```bash
OLLAMA_MODEL=<model> uv run meridian
```

Module 2 builds a proper client for local and cloud models.

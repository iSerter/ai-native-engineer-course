# Lab: an envelope for every request

You give each request of Meridian an ID, a deadline and exactly one ending. Read the lesson's [tutorial](../tutorial.md) first.

**You need** [uv](https://docs.astral.sh/uv/getting-started/installation/). No API key, and no model.

`starter/` is the solution of the last lab. New in it:

- `src/meridian/settings.py`: the port, the deadline and the model, read from the environment or from `.env`.
- `src/meridian/envelope.py`: the envelope, its record, and the middleware that puts every request into one.
- `Slowly` and `InThread` in `src/meridian/model.py`: a model on a bad day, and a client without `async`.
- `create_app()` in `src/meridian/app.py`, so that each test can have its own app.
- `.python-version`: the Python that uv takes for this project, and gets for you if you don't have it.
- `demo/slow_day.py`: a slow model, a page that gives up, and a call that blocks.

```bash
cd starter
uv sync
uv run pytest                      # 12 of 50 tests fail
uv run python demo/slow_day.py     # "page gave up", and no records
```

## Steps

The tests have the same numbers, so `uv run pytest -k test_1` runs those of step 1.

1. `src/meridian/settings.py`, **TODO 1:** refuse a deadline that comes after the page has given up.
2. `src/meridian/envelope.py`, **TODO 2:** `end` saves one record, and ignores every ending after the first.
3. `src/meridian/envelope.py`, **TODO 3:** wait for the work, the page or the deadline, whatever comes first.
4. `src/meridian/model.py`, **TODO 4:** give a client without `async` its own thread. Run the demo before and after this step, and compare what Omar waits with what Omar's record says.

```bash
uv run pytest                      # all 50 pass
uv run mypy
uv run python demo/slow_day.py     # "too late", and three records
```

Compare with `solution/` when you're done.

## Try it

```bash
SLOW_S=15 uv run meridian          # every question takes 15 seconds
```

In a second terminal, ask something. After 9 seconds, you get "too late", and the first terminal shows the record:

```bash
curl http://127.0.0.1:8000/answers \
  -H "authorization: Bearer demo-mia" -H "content-type: application/json" \
  -d '{"question": "How many lamps came back in November?"}'
```

Do it again, and press Ctrl+C after two seconds. That request ends as "cancelled".

Then try `DEADLINE_S=60 uv run meridian`. It shouldn't start.

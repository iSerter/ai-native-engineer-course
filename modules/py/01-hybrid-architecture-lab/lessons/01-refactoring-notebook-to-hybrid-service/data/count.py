"""Counts what happened in our saved runs. Run: python3 count.py (no model needed)"""

import csv
import json
import re
from pathlib import Path
from statistics import median

here = Path(__file__).parent
saved = json.loads((here / "runs.json").read_text())
with (here.parent / "lab/solution/data/orders.csv").open() as file:
    orders = list(csv.DictReader(file))
november = [one for one in orders if one["returned"].startswith("2026-11")]
grove = [one for one in orders if one["lamp"] == "Grove"]
grove_back = [one for one in grove if one["returned"]]

print("Counted by code")
print(f"  back in November: {len(november)}, refunded ${sum(float(one['price']) for one in november):,.2f}")
print(f"  Grove: {len(grove_back)} of {len(grove)} came back")

QUESTIONS = {
    "How many lamps came back in November?": (
        lambda text: re.search(r"\b22\b", text), {"measure": "returns", "month": "2026-11"}),
    "How much money did we refund for lamps that came back in November?": (
        lambda text: "2,373" in text, {"measure": "refunds", "month": "2026-11"}),
    "Which lamp has the highest return rate, and what is it?": (
        lambda text: "Grove" in text and re.search(r"19 (returns out )?of (its )?57|33", text) and "56" not in text,
        {"measure": "return_rate", "by": "lamp"}),
}
wrong_answers = []
for kind in ("notebook", "typed"):
    print(f"\n{kind}: right answers" if kind == "notebook" else f"\n{kind}: right queries")
    for question, (right, query) in QUESTIONS.items():
        runs = [run for run in saved[kind]["runs"] if run["question"] == question]
        if kind == "notebook":
            good = [run for run in runs if right(run["answer"])]
            wrong_answers += [run["answer"] for run in runs if run not in good]
        else:
            good = [run for run in runs if {k: v for k, v in run["reply"].items() if v is not None} == query]
        print(f"  {len(good)} of {len(runs)}  {question}")
        print(f"            median: {median(run['model_ms'] for run in runs) / 1000:.1f} s, "
              f"{median(run['output_tokens'] for run in runs):,.0f} output tokens")

print("\nThe wrong answers of the notebook")
for text in wrong_answers:
    print("  -", " ".join(text.split()))

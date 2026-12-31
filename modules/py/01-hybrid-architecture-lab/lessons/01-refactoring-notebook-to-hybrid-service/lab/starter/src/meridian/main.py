"""`uv run meridian` starts the server."""

import os

import uvicorn

from meridian.app import app, get_orders


def main() -> None:
    get_orders()  # a bad row should stop us here, and not later
    uvicorn.run(app, host="127.0.0.1", port=int(os.environ.get("PORT", "8000")))

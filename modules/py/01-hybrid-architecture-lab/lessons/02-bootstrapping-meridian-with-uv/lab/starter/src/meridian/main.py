"""`uv run meridian` starts the server."""

import sys

import uvicorn
from pydantic import ValidationError

from meridian.app import create_app, get_orders
from meridian.settings import Settings


def main() -> None:
    try:
        settings = Settings()
    except ValidationError as error:
        # Without the values, because one of them may be a key one day.
        problems = [f"{'.'.join(map(str, one['loc'])).upper()}: {one['msg']}" for one in error.errors()]
        sys.exit("Meridian can't start. " + "; ".join(problems))
    get_orders()  # a bad row should stop us here, and not later
    uvicorn.run(create_app(settings), host="127.0.0.1", port=settings.port, access_log=False)

"""Everything that may differ between two computers. It is read once, at the start."""

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

PAGE_GIVES_UP_S = 10


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_ignore_empty=True, extra="ignore", frozen=True)

    port: int = Field(default=8000, ge=1, le=65535)
    # TODO 1: refuse a deadline that isn't between 0 and PAGE_GIVES_UP_S. Use Field(), as for the port.
    deadline_s: float = 9
    ollama_model: str | None = None
    slow_s: float = Field(default=0, ge=0)

"""Everything that may differ between two computers. It is read once, at the start."""

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

PAGE_GIVES_UP_S = 10


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_ignore_empty=True, extra="ignore", frozen=True)

    port: int = Field(default=8000, ge=1, le=65535)
    # Before the page gives up, so that the person still sees an answer.
    deadline_s: float = Field(default=9, gt=0, lt=PAGE_GIVES_UP_S)
    ollama_model: str | None = None
    slow_s: float = Field(default=0, ge=0)

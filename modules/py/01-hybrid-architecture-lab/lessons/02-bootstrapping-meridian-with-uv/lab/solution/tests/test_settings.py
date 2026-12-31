import pytest
from pydantic import ValidationError

from meridian.main import main
from meridian.settings import Settings


def test_the_defaults_need_no_file(settings: Settings) -> None:
    assert (settings.port, settings.deadline_s, settings.ollama_model) == (8000, 9, None)


@pytest.mark.parametrize("seconds", ["10", "60", "0", "soon"])
def test_1_the_deadline_comes_before_the_page_gives_up(monkeypatch: pytest.MonkeyPatch, seconds: str) -> None:
    monkeypatch.setenv("DEADLINE_S", seconds)
    with pytest.raises(ValidationError, match="deadline_s"):
        Settings(_env_file=None)


def test_a_wrong_setting_stops_the_start_and_is_not_printed(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PORT", "secret-by-mistake")
    with pytest.raises(SystemExit, match="PORT") as stopped:
        main()
    assert "secret" not in str(stopped.value)

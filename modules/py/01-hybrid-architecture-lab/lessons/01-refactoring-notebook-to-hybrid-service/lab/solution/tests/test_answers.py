from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

from meridian.answer import may_see
from meridian.model import AskModel
from meridian.people import MIA, OMAR
from tests.conftest import Says
from tests.queries import query, reply

type UseModel = Callable[[AskModel], None]

HOW_MUCH = {"question": "How much money did we refund for lamps that came back in November?"}


def test_2_only_management_sees_what_a_lamp_costs_us() -> None:
    cost, returns = query(measure="cost_of_returns"), query(measure="returns")
    assert [may_see(MIA, cost), may_see(OMAR, cost)] == [False, True]
    assert [may_see(MIA, returns), may_see(OMAR, returns)] == [True, True]


def test_4_a_question_gets_a_number_and_says_how_it_was_read(client: TestClient) -> None:
    response = client.post("/answers", json=HOW_MUCH)
    body = response.json()
    assert response.status_code == 200
    assert body["text"] == "$2,373.00"
    assert body["read_as"] == "Refunds · all lamps · November 2026, by the day the lamp came back"
    assert len(body["numbers"][0]["orders"]) == 22


def test_4_the_answer_shows_what_it_leaves_out(client: TestClient) -> None:
    body = client.post(
        "/answers", json={"question": "How many shades cracked last month, and did the new box help?"}
    ).json()
    assert body["text"] == "9"
    assert "box" in body["not_covered"]


def test_4_mia_does_not_get_the_cost_and_omar_does(client: TestClient) -> None:
    question = {"question": "What did the returned Arden lamps from November cost us?"}
    refused = client.post("/answers", json=question)
    assert (refused.status_code, refused.json()["numbers"]) == (403, [])
    allowed = client.post("/answers", json=question, headers={"authorization": "Bearer demo-omar"})
    assert (allowed.status_code, allowed.json()["text"]) == (200, "$77.00")


def test_4_a_question_without_a_measure_finds_nothing(client: TestClient, use_model: UseModel) -> None:
    use_model(Says(reply(not_covered="the weather")))
    body = client.post("/answers", json={"question": "Will it rain?"}).json()
    assert (body["status"], body["numbers"], body["not_covered"]) == ("nothing found", [], "the weather")


@pytest.mark.parametrize(
    "bad",
    [
        "I think it was 21 lamps",
        reply(measure="orders", reason="too tall"),
        TimeoutError("http://10.0.0.7 took too long"),
    ],
)
def test_4_a_bad_reply_is_an_ending_and_not_a_crash(client: TestClient, use_model: UseModel, bad: object) -> None:
    use_model(Says(bad))
    response = client.post("/answers", json=HOW_MUCH)
    assert (response.status_code, response.json()["status"]) == (502, "failed")
    assert "21" not in response.text and "10.0.0.7" not in response.text


@pytest.mark.parametrize(
    ("body", "headers", "code"),
    [
        (HOW_MUCH, {"authorization": "Bearer nobody"}, 401),
        ({"question": "   "}, {}, 422),
        ({"question": "?" * 501}, {}, 422),
    ],
)
def test_a_bad_request_never_reaches_the_model(
    client: TestClient, use_model: UseModel, body: dict[str, str], headers: dict[str, str], code: int
) -> None:
    model = Says(reply(measure="orders"))
    use_model(model)
    assert client.post("/answers", json=body, headers=headers).status_code == code
    assert model.calls == 0

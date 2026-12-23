"""How long the brain works for a caller, how much at once, and what it answers when the model does not."""

import asyncio
import json
import logging
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from types import SimpleNamespace

import httpx
import openai
import pytest
from fastapi.testclient import TestClient

from brain import main
from brain.chat import MAX_CHARS
from brain.config import Settings
from brain.llm import LLMClient, ModelFailed
from tests.conftest import FakeLLM, judgement

IDEA = {"title": "Gauge reads off", "body": "Parts get scrapped."}
CASE = {"company": "Acme", "idea": IDEA}
READING = {"summary": "A gauge.", "dials": [], "open": ["What does it cost?"]}
STEP = {"id": "s1", "title": "Call the supplier", "column": "todo", "owner": "no owner"}
PROJECT = {"id": "p1", "title": "Gauge", "week_sent": False, "steps": [STEP], "facts": []}


@pytest.fixture
def bodies() -> dict[str, dict]:
    """The smallest request of every structured endpoint."""
    return {
        "/v1/route": {**CASE, "routes": [{"id": "r3", "type": "Quality", "owner": "Quality lead"}], "known": []},
        "/v1/read": CASE,
        "/v1/coach": {**CASE, "history": [{"role": "user", "text": "Hi"}], "reading": READING},
        "/v1/plan": CASE,
        "/v1/hint": {"company": "Acme", "idea": "A gauge", "locale": "en", "category": "too-expensive", "reason": "Costs too much."},
        "/v1/checkin": {**CASE, "round": 1, "missing": "The cost", "said": [{"who": "Lead", "text": "Fine"}]},
        "/v1/agent": {"company": "Acme", "locale": "en", "today": 5, "kinds": ["report"], "project": PROJECT},
    }


@pytest.fixture
def app(monkeypatch):
    """The API over a stack model of the test's choice."""
    def make(llm: LLMClient, key: str = "", places: int = 4) -> TestClient:
        monkeypatch.setattr(main.settings, "api_key", key)
        monkeypatch.setattr(main, "slots", asyncio.Semaphore(places))
        main.app.state.llm = llm
        return TestClient(main.app, raise_server_exceptions=False)
    yield make
    del main.app.state.llm


class Failing(FakeLLM):
    def __init__(self, error: Exception):
        super().__init__([])
        self.client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=self._create)))
        self.client.with_options = lambda **kw: self.client
        self.error, self.tries = error, []

    complete_json = LLMClient.complete_json

    def _create(self, **kw):
        self.tries.append(kw)
        raise self.error


REQUEST = httpx.Request("POST", "http://ollama:11434/v1/chat/completions")
REFUSED = openai.AuthenticationError("bad key sk-secret", response=httpx.Response(401, request=REQUEST), body=None)
ENDPOINTS = ["/v1/route", "/v1/read", "/v1/coach", "/v1/plan", "/v1/hint", "/v1/checkin", "/v1/agent"]


@pytest.mark.parametrize("path", ENDPOINTS)
@pytest.mark.parametrize("error, status", [
    (REFUSED, 502),
    (openai.APIConnectionError(request=REQUEST), 502),
    (RuntimeError("could not resolve credentials from session"), 502),
    (openai.APITimeoutError(request=REQUEST), 504),
])
def test_every_endpoint_says_when_the_model_fails(app, bodies, caplog, path, error, status):
    r = app(Failing(error)).post(path, json=bodies[path])
    assert r.status_code == status, r.text
    assert "did not answer" in r.json()["detail"]
    assert "sk-secret" not in r.text + caplog.text


def test_all_structured_endpoints_are_covered():
    posts = {r.path for r in main.app.routes if "POST" in getattr(r, "methods", ())}
    assert posts == {*ENDPOINTS, "/v1/chat/completions"}


class Slow(BaseHTTPRequestHandler):
    """A model server that never answers in time; it notes when the caller hangs up."""
    hung_up: list[float] = []

    def do_POST(self):
        self.rfile.read(int(self.headers["content-length"]))
        self.connection.settimeout(10)
        if self.connection.recv(1) == b"":
            Slow.hung_up.append(time.monotonic())

    def log_message(self, *a):
        pass


@pytest.fixture
def slow_model():
    Slow.hung_up = []
    server = ThreadingHTTPServer(("127.0.0.1", 0), Slow)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield LLMClient(Settings(llm_base_url=f"http://127.0.0.1:{server.server_port}/v1", llm_timeout=20, _env_file=None))
    server.shutdown()
    server.server_close()


@pytest.mark.parametrize("path, extra", [("/v1/route", {}), ("/v1/chat/completions", {}), ("/v1/chat/completions", {"stream": True})])
def test_the_call_ends_when_the_app_stops_waiting(app, bodies, slow_model, path, extra):
    body = {"messages": [{"role": "user", "content": "Hi"}], **extra} if "chat" in path else bodies[path]
    started = time.monotonic()
    r = app(slow_model).post(path, json=body, headers={"x-timeout-ms": "400"})
    assert r.status_code == 504
    assert time.monotonic() - started < 3  # and not 20 s, twice
    time.sleep(0.2)
    assert len(Slow.hung_up) == 1  # one call, and its connection is closed: the model server stops


@pytest.mark.parametrize("value", ["", "-5", "soon", "1e9", "²", "99999999999999"])
def test_a_deadline_that_is_no_number_is_ignored(app, bodies, value):
    r = app(FakeLLM([judgement()])).post("/v1/route", json=bodies["/v1/route"], headers={"x-timeout-ms": value.encode()})
    assert r.status_code == 200


def test_a_call_that_failed_in_passing_is_tried_once_more_within_the_deadline(monkeypatch):
    monkeypatch.setattr("brain.llm.RETRY_PAUSE", 0)
    busy = openai.InternalServerError("busy", response=httpx.Response(503, request=REQUEST), body=None)
    for error, tries in ((busy, 2), (REFUSED, 1)):
        llm = Failing(error)
        llm.deadline = time.monotonic() + 5
        with pytest.raises(ModelFailed):
            llm.complete_json("s", "u", {}, "route")
        assert len(llm.tries) == tries


class Counting(FakeLLM):
    """Notes how many calls run at the same time."""
    lock, now, most = threading.Lock(), 0, 0

    def complete_json(self, *a, **kw):
        with Counting.lock:
            Counting.now += 1
            Counting.most = max(Counting.most, Counting.now)
        time.sleep(0.15)
        with Counting.lock:
            Counting.now -= 1
        return json.dumps(judgement())


def _together(n: int, body: dict, headers: dict) -> list[int]:
    async def go():
        transport = httpx.ASGITransport(app=main.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://brain") as c:
            return [r.status_code for r in await asyncio.gather(*(c.post("/v1/route", json=body, headers=headers) for _ in range(n)))]
    return asyncio.run(go())


def test_only_so_many_model_calls_run_at_once(app, bodies):
    Counting.now = Counting.most = 0
    app(Counting([]), places=2)
    assert _together(6, bodies["/v1/route"], {}) == [200] * 6
    assert Counting.most == 2


def test_who_waits_for_a_place_waits_no_longer_than_the_app(app, bodies):
    app(Counting([]), places=1)
    assert sorted(_together(3, bodies["/v1/route"], {"x-timeout-ms": "100"})) == [200, 504, 504]
    assert main.slots._value == 1  # nothing kept a place


def test_a_streamed_answer_gives_its_place_back(app):
    llm = FakeLLM([])
    closed = []

    class Stream:
        def __iter__(self):
            return iter(())

        def close(self):
            closed.append(True)

    llm.client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=lambda **kw: Stream())))
    c = app(llm, places=1)
    body = {"messages": [{"role": "user", "content": "Hi"}], "stream": True}
    for _ in range(3):
        assert c.post("/v1/chat/completions", json=body, headers={}).status_code == 200
    assert main.slots._value == 1 and closed == [True] * 3


def test_a_key_outside_ascii_is_a_401(app, bodies):
    c = app(FakeLLM([judgement(), judgement()]), key="s3cret")
    for given in ("schlüssel".encode(), "s3crét".encode("latin-1")):
        assert c.post("/v1/route", json=bodies["/v1/route"], headers={"x-api-key": given}).status_code == 401
    assert c.post("/v1/route", json=bodies["/v1/route"], headers={"x-api-key": "s3cret"}).status_code == 200


def test_chat_refuses_more_text_than_a_model_reads(app):
    c = app(FakeLLM([]))
    for body in ({"messages": [{"role": "user", "content": "x" * MAX_CHARS}]},
                 {"messages": [{"role": "user", "content": "x" * (MAX_CHARS // 2)}] * 3},
                 {"messages": [{"role": "user", "content": "Hi"}], "tools": [{"d": "x" * MAX_CHARS}]}):
        r = c.post("/v1/chat/completions", json=body)
        assert r.status_code == 422 and "xxx" not in r.text


@pytest.mark.parametrize("key, warned", [("", True), ("s3cret", False)])
def test_a_missing_key_is_said_at_the_start(monkeypatch, caplog, key, warned):
    monkeypatch.setattr(main.settings, "api_key", key)
    main.app.state.llm = FakeLLM([])
    try:
        with caplog.at_level(logging.WARNING), TestClient(main.app) as c:
            assert c.get("/health").status_code == 200  # it starts either way
        assert ("API_KEY is not set" in caplog.text) is warned
    finally:
        del main.app.state.llm

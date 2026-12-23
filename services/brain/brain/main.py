"""NextUp brain API. Only the app calls it, from the server, inside the company's stack.

    uv run uvicorn brain.main:app --port 8000
"""

import asyncio
import hmac
import logging
import time
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator, Callable, Generator, TypeVar

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse, StreamingResponse

from brain.chat import ChatIn, chat, chat_stream
from brain.agent import agent
from brain.coach import coach
from brain.hint import hint
from brain.config import get_settings
from brain.llm import LLMClient, LLMOutputError, ModelFailed, ModelTimeout
from brain.plan import checkin, plan
from brain.read import read_idea
from brain.route import route
from brain.schemas import AgentIn, AgentOut, CheckinIn, CheckinOut, CoachIn, CoachOut, HintIn, HintOut, PlanIn, PlanOut, ReadIn, ReadOut, RouteIn, RouteOut

settings = get_settings()
logging.basicConfig(level=settings.log_level, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)  # its request lines are noise
log = logging.getLogger("brain.api")
Out = TypeVar("Out")

# One place per model call. Waiting happens here and not in a worker thread, so /health still answers when all are taken.
slots = asyncio.Semaphore(max(1, settings.llm_max_concurrent))


@asynccontextmanager
async def lifespan(app: FastAPI):
    if not settings.api_key:
        log.warning("API_KEY is not set: every request that reaches this port is answered, with the stack's model and credentials")
    if not hasattr(app.state, "llm"):  # tests inject their own client
        app.state.llm = LLMClient(settings)
    yield


# No CORS: browsers never call this service, only the app's server does.
app = FastAPI(title="NextUp brain", version="0.1.0", lifespan=lifespan, docs_url=None, redoc_url=None)


@app.exception_handler(RequestValidationError)
async def invalid_request(request: Request, exc: RequestValidationError) -> JSONResponse:
    """422 as FastAPI answers it, minus the submitted values: they may hold the company's model key."""
    errors = [{k: v for k, v in e.items() if k not in ("input", "ctx", "url")} for e in exc.errors()]
    return JSONResponse({"detail": errors}, status_code=422)


@app.middleware("http")
async def require_api_key(request: Request, call_next):
    """If API_KEY is set, every request except /health needs a matching X-API-Key header."""
    if settings.api_key and request.url.path != "/health":
        # Bytes: compare_digest refuses a str with a character outside ASCII. A header arrives as latin-1.
        given = request.headers.get("x-api-key", "").encode("latin-1")
        if not hmac.compare_digest(given, settings.api_key.encode()):
            return JSONResponse({"detail": "missing or invalid X-API-Key"}, status_code=401)
    return await call_next(request)


def deadline_of(request: Request) -> float | None:
    """When the app stops waiting: it sends the milliseconds it gives this call. None from an app that does not."""
    ms = request.headers.get("x-timeout-ms", "")
    return time.monotonic() + int(ms) / 1000 if ms.isascii() and ms.isdigit() and 0 < len(ms) < 10 else None


async def take_slot(deadline: float | None) -> None:
    """Waits for a free place, not longer than the caller does."""
    wait = settings.llm_timeout if deadline is None else deadline - time.monotonic()
    try:
        await asyncio.wait_for(slots.acquire(), wait)
    except TimeoutError:
        raise ModelTimeout("no free slot")


@asynccontextmanager
async def model_errors(name: str) -> AsyncIterator[None]:
    """What went wrong with the model as a status the app can read; the log gets the error's type, never a text."""
    try:
        yield
    except LLMOutputError as e:
        log.error("%s failed: %s", name, e)
        raise HTTPException(502, "The language model returned invalid output. Please retry.")
    except ModelTimeout as e:
        log.error("%s timed out: %s", name, e)
        raise HTTPException(504, "The language model did not answer in time.")
    except ModelFailed as e:
        log.error("%s failed: %s", name, e)
        raise HTTPException(502, "The language model did not answer. Please retry.")


async def answer(name: str, job: Callable[[LLMClient, Any], Out], body: Any, request: Request) -> Out:
    """One structured answer, with a client of its own that knows the caller's deadline."""
    async with model_errors(name):
        llm: LLMClient = request.app.state.llm.for_request(body.llm)
        llm.deadline = deadline_of(request)
        await take_slot(llm.deadline)
        try:
            return await run_in_threadpool(job, llm, body)
        finally:
            slots.release()


class ModelStream(StreamingResponse):
    """A streamed answer that keeps its slot until it ends, also when the app hangs up; then the model is stopped."""

    def __init__(self, events: Generator[str, None, None]):
        super().__init__(events, media_type="text/event-stream", headers={"cache-control": "no-store"})
        self.events = events

    async def __call__(self, scope, receive, send) -> None:
        try:
            await super().__call__(scope, receive, send)
        finally:
            slots.release()
            self.events.close()


@app.post("/v1/route", response_model=RouteOut)
async def post_route(body: RouteIn, request: Request) -> RouteOut:
    out = await answer("route", route, body, request)
    if settings.log_content:
        log.info("route idea=%r -> %s", body.idea.title, out.route_id)
    log.info("route rows=%d known=%d route=%s same_as=%s ms=%d",
             len(body.routes), len(body.known), out.route_id, out.same_as, out.ms)
    return out


@app.post("/v1/read", response_model=ReadOut)
async def post_read(body: ReadIn, request: Request) -> ReadOut:
    """The reading of an idea: what the raise page shows on every turn."""
    out = await answer("read", read_idea, body, request)
    log.info("read known=%d overall=%d route=%s same_as=%s open=%d ms=%d",
             len(body.known), out.overall, out.route_id, out.same_as, len(out.open), out.ms)
    return out


@app.post("/v1/coach", response_model=CoachOut)
async def post_coach(body: CoachIn, request: Request) -> CoachOut:
    out = await answer("coach", coach, body, request)
    if settings.log_content:
        log.info("coach idea=%r -> %r", body.idea.title, out.question)
    log.info("coach turns=%d known=%d point=%s earlier=%s ms=%d",
             len(body.history), len(body.known), out.open_point, out.earlier_id, out.ms)
    return out


@app.post("/v1/plan", response_model=PlanOut, response_model_exclude_unset=True)
async def post_plan(body: PlanIn, request: Request) -> PlanOut:
    """An accepted idea: its first steps and the number to measure it on (v1), or with templates the whole plan (v2). The lead picks."""
    out = await answer("plan", plan, body, request)
    log.info("plan steps=%d metric=%s v2=%s ms=%d", len(out.steps), out.metric is not None, out.plan is not None, out.ms)
    return out


@app.post("/v1/hint", response_model=HintOut)
async def post_hint(body: HintIn, request: Request) -> HintOut:
    """The reason given for a no: ok, or one sentence on what is missing. Nothing is stored; the reason is never logged."""
    out = await answer("hint", hint, body, request)
    log.info("hint category=%s ok=%s ms=%d", body.category, out.ok, out.ms)
    return out


@app.post("/v1/checkin", response_model=CheckinOut)
async def post_checkin(body: CheckinIn, request: Request) -> CheckinOut:
    """A discussion round: a draft of its check-in. The desk holder edits it."""
    out = await answer("checkin", checkin, body, request)
    log.info("checkin round=%d said=%d next=%s open=%d ms=%d", body.round, len(body.said), out.next, len(out.open), out.ms)
    return out


@app.post("/v1/agent", response_model=AgentOut)
async def post_agent(body: AgentIn, request: Request) -> AgentOut:
    """A running project: at most three suggestions, one per wanted kind. The agent drafts; people decide."""
    out = await answer("agent", agent, body, request)
    log.info("agent steps=%d facts=%d kinds=%s suggestions=%d ms=%d",
             len(body.project.steps), len(body.project.facts), ",".join(body.kinds), len(out.suggestions), out.ms)
    return out


@app.post("/v1/chat/completions")
async def post_chat(body: ChatIn, request: Request):
    """The model on this stack for the app's free calls (assistant, context draft). Never logs their text."""
    async with model_errors("chat"):
        llm: LLMClient = request.app.state.llm.for_request(None)
        llm.deadline = deadline_of(request)
        await take_slot(llm.deadline)
        streaming = False
        try:
            out = await run_in_threadpool(chat_stream if body.stream else chat, llm, body)
            streaming = body.stream
        finally:
            if not streaming:
                slots.release()
    log.info("chat stream=%s messages=%d tools=%d", body.stream, len(body.messages), len(body.tools or []))
    return ModelStream(out) if streaming else out


@app.get("/health")
def health(request: Request):
    llm: LLMClient = request.app.state.llm
    state = llm.health()
    return {
        "status": "ok" if state["reachable"] and state["model_available"] else "degraded",
        "llm": {"model": llm.settings.llm_model, **state},
    }

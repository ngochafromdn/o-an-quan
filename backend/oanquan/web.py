"""The same API as ``api.py``, without a web server.

GitHub Pages can only serve static files, so on the hosted version the
browser runs this Python package itself (with Pyodide, in a Web Worker) and
the frontend calls :func:`handle` instead of sending HTTP requests. Routes,
inputs and replies match ``api.py``, so the frontend code is the same in both
modes.

    handle("POST", "/games", '{"level": 3, "human_first": true}')
    -> '{"status": 201, "data": {...game view...}}'
"""

from __future__ import annotations

import json
import re
from typing import Any

from .bots import LEVELS
from .engine import Direction, IllegalMoveError, Move
from .session import GameSession, NotYourTurnError, SessionStore
from .tutorial import build_tutorial

# One player per browser tab, so a small store is plenty.
store = SessionStore(capacity=20)


class WebError(Exception):
    def __init__(self, status: int, detail: str) -> None:
        super().__init__(detail)
        self.status = status
        self.detail = detail


def reasoning_payload(decision: Any) -> dict[str, Any]:
    """The bot's view of every option, as shown in the ``?coach`` panel."""
    return {
        "metric": decision.metric,
        "explanation": decision.explanation,
        "options": [{"move": o.move, "value": o.value} for o in decision.options],
        "chosen": decision.move.label,
    }


def _game(game_id: str) -> GameSession:
    game = store.get(game_id)
    if game is None:
        raise WebError(404, "game not found (it may have expired)")
    return game


def _int(body: dict[str, Any], key: str, lo: int, hi: int, default: int | None = None) -> int:
    value = body.get(key, default)
    if isinstance(value, bool) or not isinstance(value, int) or not lo <= value <= hi:
        raise WebError(422, f"{key} must be an integer from {lo} to {hi}")
    return value


def _new_game(body: dict[str, Any]) -> dict[str, Any]:
    level = _int(body, "level", 1, 3)
    target = _int(body, "target", 10, 70, default=40)
    human_first = body.get("human_first", True)
    if not isinstance(human_first, bool):
        raise WebError(422, "human_first must be true or false")
    seed = body.get("seed")
    if seed is not None and (isinstance(seed, bool) or not isinstance(seed, int)):
        raise WebError(422, "seed must be an integer")
    return store.create(level, human_first, target, seed).view()


def _human_move(game: GameSession, body: dict[str, Any]) -> dict[str, Any]:
    pit = _int(body, "pit", 1, 5)
    if body.get("direction") not in ("L", "R"):
        raise WebError(422, "direction must be L or R")
    move = Move(pit, Direction(body["direction"]))
    try:
        entry, events = game.human_move(move)
    except NotYourTurnError as e:
        raise WebError(409, str(e)) from e
    except IllegalMoveError as e:
        raise WebError(422, str(e)) from e
    return {"actor": "you", "move": move.label, "entry": entry, "events": events,
            "reasoning": None, "game": game.view()}


def _bot_move(game: GameSession) -> dict[str, Any]:
    try:
        entry, events, decision = game.bot_move()
    except NotYourTurnError as e:
        raise WebError(409, str(e)) from e
    except IllegalMoveError as e:
        raise WebError(422, str(e)) from e
    return {"actor": "bot", "move": decision.move.label, "entry": entry, "events": events,
            "reasoning": reasoning_payload(decision), "game": game.view()}


def route(method: str, path: str, body: dict[str, Any]) -> tuple[int, Any]:
    """Dispatch one call. ``path`` is the part after ``/api``."""
    if method == "GET" and path == "/health":
        return 200, {"status": "ok"}
    if method == "GET" and path == "/levels":
        return 200, LEVELS
    if method == "GET" and path == "/tutorial":
        return 200, build_tutorial()
    if method == "POST" and path == "/games":
        return 201, _new_game(body)
    m = re.fullmatch(r"/games/([\w-]+)(/moves|/bot-move)?", path)
    if m:
        game_id, action = m.groups()
        if action is None and method == "GET":
            return 200, _game(game_id).view()
        if action is None and method == "DELETE":
            store.delete(game_id)
            return 204, None
        if action == "/moves" and method == "POST":
            return 200, _human_move(_game(game_id), body)
        if action == "/bot-move" and method == "POST":
            return 200, _bot_move(_game(game_id))
    raise WebError(404, f"no route for {method} {path}")


def handle(method: str, path: str, body_json: str = "") -> str:
    """JSON in, JSON out: ``{"status": ..., "data": ...}`` or ``{"status": ..., "detail": ...}``."""
    try:
        body = json.loads(body_json) if body_json else {}
        if not isinstance(body, dict):
            raise WebError(422, "body must be a JSON object")
        status, data = route(method, path, body)
        return json.dumps({"status": status, "data": data})
    except WebError as e:
        return json.dumps({"status": e.status, "detail": e.detail})
    except json.JSONDecodeError:
        return json.dumps({"status": 400, "detail": "invalid JSON"})

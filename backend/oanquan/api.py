"""HTTP API (FastAPI) + static hosting of the frontend.

Run:  uvicorn oanquan.api:app --reload      (from the ``backend`` folder)
Docs: http://localhost:8000/docs            (auto-generated OpenAPI)
"""

from __future__ import annotations

from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .bots import LEVELS
from .engine import Direction, IllegalMoveError, Move
from .session import GameSession, NotYourTurnError, SessionStore
from .tutorial import build_tutorial

FRONTEND_DIR = Path(__file__).resolve().parents[2] / "frontend"

app = FastAPI(title="Ô Ăn Quan", version="1.0.0",
              description="Vietnamese mancala vs. a strategic bot.")
store = SessionStore()


# ---------------------------------------------------------------- schemas
class NewGameRequest(BaseModel):
    level: Literal[1, 2, 3]
    human_first: bool = True
    target: int = Field(40, ge=10, le=70)
    seed: int | None = Field(None, description="Seed the bot's RNG for reproducible demos.")


class MoveRequest(BaseModel):
    pit: int = Field(..., ge=1, le=5, description="Pit number 1..5 from your left.")
    direction: Literal["L", "R"] = Field(..., description="L = clockwise, R = counter-clockwise.")


class TurnResponse(BaseModel):
    actor: Literal["you", "bot"]
    move: str
    entry: dict[str, Any]
    events: list[dict[str, Any]]
    reasoning: dict[str, Any] | None = None
    game: dict[str, Any]


# ---------------------------------------------------------------- helpers
def _get(game_id: str) -> GameSession:
    game = store.get(game_id)
    if game is None:
        raise HTTPException(404, "game not found (it may have expired)")
    return game


# ---------------------------------------------------------------- routes
@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/levels")
def levels() -> dict[int, dict[str, str]]:
    return LEVELS


@app.get("/api/tutorial")
def tutorial() -> list[dict[str, Any]]:
    """Positions + engine-computed event traces for the How-to-play screen."""
    return build_tutorial()


@app.post("/api/games", status_code=201)
def new_game(req: NewGameRequest) -> dict[str, Any]:
    return store.create(req.level, req.human_first, req.target, req.seed).view()


@app.get("/api/games/{game_id}")
def get_game(game_id: str) -> dict[str, Any]:
    return _get(game_id).view()


@app.delete("/api/games/{game_id}", status_code=204)
def delete_game(game_id: str) -> None:
    store.delete(game_id)


@app.post("/api/games/{game_id}/moves")
def human_move(game_id: str, req: MoveRequest) -> TurnResponse:
    game = _get(game_id)
    move = Move(req.pit, Direction(req.direction))
    try:
        entry, events = game.human_move(move)
    except NotYourTurnError as e:
        raise HTTPException(409, str(e)) from e
    except IllegalMoveError as e:
        raise HTTPException(422, str(e)) from e
    return TurnResponse(actor="you", move=move.label, entry=entry, events=events, game=game.view())


@app.post("/api/games/{game_id}/bot-move")
def bot_move(game_id: str) -> TurnResponse:
    game = _get(game_id)
    try:
        entry, events, decision = game.bot_move()
    except NotYourTurnError as e:
        raise HTTPException(409, str(e)) from e
    except IllegalMoveError as e:
        raise HTTPException(422, str(e)) from e
    reasoning = {
        "metric": decision.metric,
        "explanation": decision.explanation,
        "options": [{"move": o.move, "value": o.value} for o in decision.options],
        "chosen": decision.move.label,
    }
    return TurnResponse(actor="bot", move=decision.move.label, entry=entry, events=events,
                        reasoning=reasoning, game=game.view())


# Static frontend last, so /api/* routes win.
if FRONTEND_DIR.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")

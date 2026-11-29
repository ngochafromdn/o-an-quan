"""Tutorial scenarios for the "How to play" screen.

Each scenario is a small hand-picked position plus one move. The event trace
is produced by the real engine, so the tutorial can never drift from the
rules the game actually uses. The frontend owns the wording; this module
owns the positions.
"""

from __future__ import annotations

from typing import Any

from .engine import BOT, HUMAN, GameState, Move, apply_move

#             Q  1  2  3  4  5  Q  7  8  9 10 11
_SCENARIOS: list[tuple[str, list[int], str | None, int, tuple[int, int]]] = [
    ("board",   [0, 5, 5, 5, 5, 5, 0, 5, 5, 5, 5, 5], None, HUMAN, (0, 0)),
    ("sow",     [0, 1, 3, 0, 0, 0, 0, 2, 3, 2, 3, 2], "R2", HUMAN, (0, 0)),
    ("continue", [0, 2, 0, 0, 3, 0, 0, 0, 0, 0, 2, 2], "R1", HUMAN, (0, 0)),
    ("capture", [0, 1, 1, 0, 2, 0, 1, 0, 4, 0, 3, 2], "R4", HUMAN, (0, 0)),
    ("quan",    [0, 2, 1, 1, 0, 0, 2, 3, 2, 1, 2, 2], "R3", HUMAN, (0, 0)),
    ("stop",    [0, 2, 0, 0, 0, 1, 0, 2, 3, 2, 2, 3], "L5", HUMAN, (0, 0)),
    ("reseed",  [0, 0, 0, 0, 0, 0, 3, 2, 1, 0, 1, 2], "R2", BOT, (12, 8)),
]


def build_tutorial() -> list[dict[str, Any]]:
    steps = []
    for key, stones, label, mover, scores in _SCENARIOS:
        state = GameState(tuple(stones), (True, True), scores, mover)
        step: dict[str, Any] = {
            "id": key,
            "board": {"stones": list(state.stones), "ingots": list(state.ingots)},
            "scores": {"you": scores[HUMAN], "bot": scores[BOT]},
            "actor": "you" if mover == HUMAN else "bot",
            "move": label,
            "events": [],
        }
        if label:
            step["events"] = apply_move(state, Move.parse(label)).events
        steps.append(step)
    return steps

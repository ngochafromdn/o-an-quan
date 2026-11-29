"""Bot strategies.

Every bot implements the same tiny interface, ``choose(state, rng) -> Decision``,
so the API, the tournament script and the tests can treat them uniformly
(Strategy pattern). A :class:`Decision` carries not just the move but the
bot's *reasoning*: a value for every legal option, which the UI shows live
during the demo so the audience can see why a move was picked.

Levels (from the project plan):

* **Level 1 - RandomBot**: uniform mixed strategy over the legal moves.
* **Level 2 - GreedyBot**: one-step best response; maximise the bot's own
  score at the end of this turn.
* **Level 3 - MinimaxBot**: backward induction on a depth-limited game tree
  (6 plies, alpha-beta pruning), maximising (bot score - opponent score) assuming the
  opponent best-responds at every ply.
"""

from __future__ import annotations

import math
import random
from dataclasses import dataclass, field
from typing import Protocol

from .engine import DRAW, GameState, Move, apply_move

WIN_BONUS = 1_000.0


@dataclass(frozen=True)
class Option:
    move: str
    value: float


@dataclass(frozen=True)
class Decision:
    move: Move
    options: list[Option] = field(default_factory=list)  # one per legal move
    metric: str = ""  # what ``Option.value`` means, for the UI
    explanation: str = ""


class Bot(Protocol):
    name: str
    level: int

    def choose(self, state: GameState, rng: random.Random) -> Decision: ...


def _pick_best(options: list[Option], rng: random.Random) -> Option:
    best = max(o.value for o in options)
    return rng.choice([o for o in options if math.isclose(o.value, best)])


class RandomBot:
    name, level = "Random", 1

    def choose(self, state: GameState, rng: random.Random) -> Decision:
        legal = state.legal_moves()
        p = 1 / len(legal)
        move = rng.choice(legal)
        return Decision(
            move,
            [Option(m.label, round(p, 3)) for m in legal],
            metric="probability",
            explanation=f"Picked uniformly at random among {len(legal)} legal moves.",
        )


class GreedyBot:
    name, level = "Greedy", 2

    def choose(self, state: GameState, rng: random.Random) -> Decision:
        options = [Option(m.label, apply_move(state, m).gained) for m in state.legal_moves()]
        best = _pick_best(options, rng)
        return Decision(
            Move.parse(best.move),
            options,
            metric="points this turn",
            explanation=f"{best.move} captures the most points right now (+{best.value:g}).",
        )


def evaluate(state: GameState, me: int) -> float:
    """Static evaluation from ``me``'s point of view: score difference,
    plus a large bonus/penalty for a decided game (prefer faster wins)."""
    diff = state.scores[me] - state.scores[1 - me]
    if state.over:
        if state.winner == me:
            return WIN_BONUS + diff - state.turn * 1e-3
        if state.winner not in (None, DRAW):
            return -WIN_BONUS + diff + state.turn * 1e-3
    return float(diff)


class MinimaxBot:
    name, level = "Minimax", 3

    def __init__(self, depth: int = 4) -> None:
        if depth < 1:
            raise ValueError("depth must be >= 1")
        self.depth = depth
        self.nodes = 0  # nodes searched by the last ``choose`` (for analysis)

    def _search(self, state: GameState, depth: int, alpha: float, beta: float, me: int) -> float:
        self.nodes += 1
        if depth == 0 or state.over:
            return evaluate(state, me)
        children = [apply_move(state, m).state for m in state.legal_moves()]
        # Move ordering (greedy first) makes alpha-beta prune far more.
        maximizing = state.to_move == me
        children.sort(key=lambda s: evaluate(s, me), reverse=maximizing)
        if maximizing:
            value = -math.inf
            for child in children:
                value = max(value, self._search(child, depth - 1, alpha, beta, me))
                alpha = max(alpha, value)
                if alpha >= beta:
                    break
            return value
        value = math.inf
        for child in children:
            value = min(value, self._search(child, depth - 1, alpha, beta, me))
            beta = min(beta, value)
            if alpha >= beta:
                break
        return value

    def choose(self, state: GameState, rng: random.Random) -> Decision:
        me = state.to_move
        self.nodes = 0
        # Each root option gets a full-window search so the values shown in
        # the UI are exact minimax values, not alpha-beta bounds.
        options = [
            Option(m.label, round(self._search(apply_move(state, m).state, self.depth - 1,
                                               -math.inf, math.inf, me), 3))
            for m in state.legal_moves()
        ]
        best = _pick_best(options, rng)
        v = best.value
        if v >= WIN_BONUS / 2:
            why = "a forced win"
        elif v <= -WIN_BONUS / 2:
            why = "the least bad line (a loss is forced)"
        else:
            why = f"a guaranteed score lead of {v:+.0f}"
        return Decision(
            Move.parse(best.move),
            options,
            metric=f"minimax value ({self.depth}-ply)",
            explanation=(f"Looking {self.depth} plies ahead and assuming you reply optimally, "
                         f"{best.move} secures {why}. Searched {self.nodes} positions."),
        )


def make_bot(level: int) -> Bot:
    if level == 1:
        return RandomBot()
    if level == 2:
        return GreedyBot()
    if level == 3:
        return MinimaxBot(depth=6)
    raise ValueError(f"unknown level {level}")


LEVELS = {
    1: {"name": "Level 1", "bot": "Random",
        "blurb": "Picks any legal move uniformly at random (a mixed strategy)."},
    2: {"name": "Level 2", "bot": "Greedy",
        "blurb": "Best response for this turn only: grabs the most points now."},
    3: {"name": "Level 3", "bot": "Minimax",
        "blurb": "Backward induction 6 moves deep: plans for your best reply."},
}

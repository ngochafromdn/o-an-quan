"""Pure rules engine for Ô Ăn Quan (Vietnamese mancala).

This module has **no I/O and no framework dependencies**. Every function is
deterministic and every state is immutable, which makes the engine:

* trivially unit-testable,
* safe to share between the web API, the bots' search trees and the
  offline tournament script,
* the single source of truth for the rules (the frontend never re-implements
  them; it only replays the event trace produced here).

Board layout (indices of the 12-position ring, as seen on screen)::

          bot n=5  n=4  n=3  n=2  n=1
            [11] [10] [ 9] [ 8] [ 7]
    ( 0 )                              ( 6 )
    Quan    [ 1] [ 2] [ 3] [ 4] [ 5]   Quan
          you n=1  n=2  n=3  n=4  n=5

Increasing index runs counter-clockwise on screen, so:

* ``R`` (counter-clockwise) = +1
* ``L`` (clockwise)         = -1

For the human (bottom row) the left arrow therefore moves stones to the left,
and for the bot (top row, seated opposite) ``L`` moves stones to *its* left.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any

N_POSITIONS = 12
QUAN_POSITIONS: tuple[int, int] = (0, 6)
PITS_PER_SIDE = 5
STONES_PER_PIT = 5
QUAN_VALUE = 10  # the big gold ingot
RESEED_COST = PITS_PER_SIDE
DEFAULT_TARGET = 40
MAX_TURNS = 400  # safety valve against pathological cycles
MAX_SOW_STEPS = 2_000  # safety valve inside a single turn

# Traditional rule: when the position after the last drop is a Quan - empty or
# not - the turn ends; a Quan never acts as the "empty gap" of a capture (it
# can still BE captured). Set to False for the older variant in which an empty
# Quan counts as an ordinary empty position.
STOP_AT_ANY_QUAN = True

HUMAN, BOT = 0, 1  # player 0 sits at the bottom, player 1 at the top
DRAW = -1


class Direction(str, Enum):
    L = "L"  # clockwise
    R = "R"  # counter-clockwise

    @property
    def step(self) -> int:
        return -1 if self is Direction.L else 1


class IllegalMoveError(ValueError):
    """Raised when a move is not legal in the given state."""


def pit_index(player: int, n: int) -> int:
    """Map a player's pit number (1..5, from that player's left) to a ring index."""
    if not 1 <= n <= PITS_PER_SIDE:
        raise IllegalMoveError(f"pit must be 1..{PITS_PER_SIDE}, got {n}")
    return n if player == 0 else 6 + n


def owner_of(index: int) -> int | None:
    """Return the player owning a Dan pit, or ``None`` for a Quan."""
    if index in QUAN_POSITIONS:
        return None
    return 0 if index < 6 else 1


@dataclass(frozen=True, slots=True)
class Move:
    pit: int  # 1..5 from the mover's own left
    direction: Direction

    @property
    def label(self) -> str:
        return f"{self.direction.value}{self.pit}"

    @classmethod
    def parse(cls, label: str) -> "Move":
        label = label.strip().upper()
        if len(label) != 2 or label[0] not in "LR" or not label[1].isdigit():
            raise IllegalMoveError(f"bad move label {label!r}")
        return cls(int(label[1]), Direction(label[0]))

    def __str__(self) -> str:  # pragma: no cover - convenience
        return self.label


ALL_MOVES: tuple[Move, ...] = tuple(
    Move(n, d) for d in (Direction.L, Direction.R) for n in range(1, PITS_PER_SIDE + 1)
)  # Move 1..10 = L1..L5, R1..R5 (the mapping from the planning doc)


@dataclass(frozen=True, slots=True)
class GameState:
    stones: tuple[int, ...]  # small stones (1 point each) per ring position
    ingots: tuple[bool, bool]  # big ingot still at position 0 / position 6?
    scores: tuple[int, int]
    to_move: int
    target: int = DEFAULT_TARGET
    turn: int = 0
    over: bool = False
    winner: int | None = None  # 0, 1, DRAW, or None while playing
    end_reason: str | None = None

    # ------------------------------------------------------------------ setup
    @classmethod
    def initial(cls, first: int = HUMAN, target: int = DEFAULT_TARGET) -> "GameState":
        stones = tuple(0 if i in QUAN_POSITIONS else STONES_PER_PIT for i in range(N_POSITIONS))
        return cls(stones=stones, ingots=(True, True), scores=(0, 0), to_move=first, target=target)

    # --------------------------------------------------------------- queries
    def has_ingot(self, index: int) -> bool:
        if index == QUAN_POSITIONS[0]:
            return self.ingots[0]
        if index == QUAN_POSITIONS[1]:
            return self.ingots[1]
        return False

    def is_empty(self, index: int) -> bool:
        return self.stones[index] == 0 and not self.has_ingot(index)

    def value_at(self, index: int) -> int:
        return self.stones[index] + (QUAN_VALUE if self.has_ingot(index) else 0)

    def side_total(self, player: int) -> int:
        return sum(self.stones[pit_index(player, n)] for n in range(1, PITS_PER_SIDE + 1))

    def legal_moves(self) -> list[Move]:
        if self.over:
            return []
        return [m for m in ALL_MOVES if self.stones[pit_index(self.to_move, m.pit)] > 0]

    def to_dict(self) -> dict[str, Any]:
        return {
            "stones": list(self.stones),
            "ingots": list(self.ingots),
            "scores": list(self.scores),
            "to_move": self.to_move,
            "target": self.target,
            "turn": self.turn,
            "over": self.over,
            "winner": self.winner,
            "end_reason": self.end_reason,
        }


@dataclass(frozen=True, slots=True)
class TurnResult:
    state: GameState  # state after the move (and after the next player's reseed, if any)
    events: list[dict[str, Any]] = field(default_factory=list)  # animation/explanation trace
    gained: int = 0  # change to the mover's score during the move itself
    reseed: dict[str, Any] | None = None  # set if the *next* player had to reseed


class _Board:
    """Mutable scratch board used while resolving one turn."""

    __slots__ = ("stones", "ingots", "scores")

    def __init__(self, state: GameState) -> None:
        self.stones = list(state.stones)
        self.ingots = list(state.ingots)
        self.scores = list(state.scores)

    def has_ingot(self, i: int) -> bool:
        return (i == 0 and self.ingots[0]) or (i == 6 and self.ingots[1])

    def is_empty(self, i: int) -> bool:
        return self.stones[i] == 0 and not self.has_ingot(i)

    def take(self, i: int) -> tuple[int, bool]:
        """Remove everything at ``i``; return (small stones, had ingot)."""
        small, ingot = self.stones[i], self.has_ingot(i)
        self.stones[i] = 0
        if i == 0:
            self.ingots[0] = False
        elif i == 6:
            self.ingots[1] = False
        return small, ingot


def apply_move(state: GameState, move: Move) -> TurnResult:
    """Play ``move`` for ``state.to_move`` and return the resulting state + trace.

    Sowing & capture rules (from the project plan): after the last stone is
    dropped at position *i* (moving in direction *d*):

    1. **Eat** - if *i+d* is empty and *i+2d* is not, capture *i+2d*; then keep
       capturing *i+4d*, *i+6d*, ... as long as the gap before it is empty and
       it is non-empty. A Quan (with its ingot) can be eaten this way.
    2. **Stop** - if *i+d* is a Quan (empty or not, see ``STOP_AT_ANY_QUAN``),
       or *i+d* and *i+2d* are both empty, the turn ends.
    3. **Continue** - if *i+d* is a non-empty Dan pit, pick up all its stones
       and keep sowing in the same direction, then go back to step 1.
    """
    if state.over:
        raise IllegalMoveError("game is over")
    start = pit_index(state.to_move, move.pit)
    if state.stones[start] == 0:
        raise IllegalMoveError(f"pit {move.pit} is empty")

    p, d = state.to_move, move.direction.step
    b = _Board(state)
    events: list[dict[str, Any]] = []
    before = b.scores[p]

    pos = start
    hand, _ = b.take(pos)
    events.append({"type": "pickup", "pos": pos, "count": hand})
    steps = 0

    while True:
        # --- sow
        while hand > 0:
            pos = (pos + d) % N_POSITIONS
            b.stones[pos] += 1
            hand -= 1
            steps += 1
            events.append({"type": "drop", "pos": pos})
        if steps > MAX_SOW_STEPS:  # pragma: no cover - defensive only
            events.append({"type": "stop", "reason": "step_limit"})
            break

        nxt = (pos + d) % N_POSITIONS
        if STOP_AT_ANY_QUAN and nxt in QUAN_POSITIONS:
            events.append({"type": "stop", "reason": "quan", "pos": nxt})
            break
        if b.is_empty(nxt):
            target = (nxt + d) % N_POSITIONS
            if b.is_empty(target):
                events.append({"type": "stop", "reason": "two_empty", "pos": nxt})
                break
            # --- eat (possibly a chain)
            while True:
                small, ingot = b.take(target)
                points = small + (QUAN_VALUE if ingot else 0)
                b.scores[p] += points
                events.append(
                    {"type": "capture", "pos": target, "stones": small, "ingot": ingot,
                     "points": points, "player": p}
                )
                gap, nxt_target = (target + d) % N_POSITIONS, (target + 2 * d) % N_POSITIONS
                gap_ok = not (STOP_AT_ANY_QUAN and gap in QUAN_POSITIONS)
                if gap_ok and b.is_empty(gap) and not b.is_empty(nxt_target):
                    target = nxt_target
                    continue
                break
            break
        if nxt in QUAN_POSITIONS:
            events.append({"type": "stop", "reason": "quan", "pos": nxt})
            break
        # --- continue: pick up the next pit and keep sowing
        pos = nxt
        hand, _ = b.take(pos)
        events.append({"type": "pickup", "pos": pos, "count": hand})

    gained = b.scores[p] - before
    return _finish_turn(state, b, events, gained)


def _sweep(b: _Board, events: list[dict[str, Any]]) -> None:
    """End of game: each player collects the stones left in their own row."""
    for player in (0, 1):
        for n in range(1, PITS_PER_SIDE + 1):
            i = pit_index(player, n)
            if b.stones[i]:
                k, _ = b.take(i)
                b.scores[player] += k
                events.append({"type": "sweep", "pos": i, "stones": k, "player": player})


def _winner_by_score(scores: list[int]) -> int:
    if scores[0] == scores[1]:
        return DRAW
    return 0 if scores[0] > scores[1] else 1


def _finish_turn(state: GameState, b: _Board, events: list[dict[str, Any]], gained: int) -> TurnResult:
    p, q = state.to_move, 1 - state.to_move
    turn = state.turn + 1

    def done(winner: int, reason: str) -> TurnResult:
        events.append({"type": "game_over", "winner": winner, "reason": reason})
        new = GameState(tuple(b.stones), (b.ingots[0], b.ingots[1]), (b.scores[0], b.scores[1]),
                        q, state.target, turn, True, winner, reason)
        return TurnResult(new, events, gained)

    if b.scores[p] >= state.target:
        return done(p, "target")
    if b.is_empty(0) and b.is_empty(6):
        _sweep(b, events)
        return done(_winner_by_score(b.scores), "quans_captured")
    if turn >= MAX_TURNS:
        _sweep(b, events)
        return done(_winner_by_score(b.scores), "turn_limit")

    # The next player must have something to sow. If their row is empty they
    # spend 5 of their points to put one stone back in each pit; if they
    # cannot afford it the game ends (simplification of the borrowing rule).
    reseed = None
    if all(b.stones[pit_index(q, n)] == 0 for n in range(1, PITS_PER_SIDE + 1)):
        if b.scores[q] >= RESEED_COST:
            b.scores[q] -= RESEED_COST
            for n in range(1, PITS_PER_SIDE + 1):
                b.stones[pit_index(q, n)] = 1
            reseed = {"type": "reseed", "player": q, "cost": RESEED_COST}
            events.append(reseed)
        else:
            _sweep(b, events)
            return done(_winner_by_score(b.scores), "no_stones")

    new = GameState(tuple(b.stones), (b.ingots[0], b.ingots[1]), (b.scores[0], b.scores[1]),
                    q, state.target, turn)
    return TurnResult(new, events, gained, reseed)

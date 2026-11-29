"""Game sessions: turn management, history and an in-memory store.

The session layer sits between the pure engine and the HTTP layer. It owns the
*who is the human / who is the bot* mapping, enforces turn order, records the
history log, and serialises concurrent requests on the same game with a lock.
"""

from __future__ import annotations

import random
import secrets
import threading
import time
from collections import OrderedDict
from dataclasses import dataclass, field
from typing import Any

from .bots import Bot, Decision, make_bot
from .engine import BOT, DRAW, HUMAN, DEFAULT_TARGET, GameState, IllegalMoveError, Move, apply_move

ACTOR = {HUMAN: "you", BOT: "bot"}


class NotYourTurnError(RuntimeError):
    pass


@dataclass
class GameSession:
    id: str
    level: int
    state: GameState
    bot: Bot
    rng: random.Random
    history: list[dict[str, Any]] = field(default_factory=list)
    lock: threading.Lock = field(default_factory=threading.Lock, repr=False)
    touched: float = field(default_factory=time.monotonic)

    # ------------------------------------------------------------------ play
    def _record(self, player: int, move: Move, result_gained: int,
                events: list[dict[str, Any]], reseed: dict[str, Any] | None) -> dict[str, Any]:
        captures = [e for e in events if e["type"] == "capture"]
        entry = {
            "turn": len([h for h in self.history if h["kind"] == "move"]) + 1,
            "kind": "move",
            "actor": ACTOR[player],
            "move": move.label,
            "delta": result_gained,
            "captures": len(captures),
            "ingots": sum(1 for c in captures if c["ingot"]),
        }
        self.history.append(entry)
        if reseed:
            self.history.append({"kind": "reseed", "actor": ACTOR[reseed["player"]],
                                 "move": "reseed", "delta": -reseed["cost"]})
        if self.state.over:
            sweeps = [e for e in events if e["type"] == "sweep"]
            for pl in (HUMAN, BOT):
                got = sum(e["stones"] for e in sweeps if e["player"] == pl)
                if got:
                    self.history.append({"kind": "sweep", "actor": ACTOR[pl],
                                         "move": "collect", "delta": got})
        return entry

    def _play(self, player: int, move: Move) -> tuple[dict[str, Any], list[dict[str, Any]]]:
        if self.state.over:
            raise IllegalMoveError("game is over")
        if self.state.to_move != player:
            raise NotYourTurnError(f"it is {ACTOR[self.state.to_move]}'s turn")
        result = apply_move(self.state, move)
        self.state = result.state
        self.touched = time.monotonic()
        entry = self._record(player, move, result.gained, result.events, result.reseed)
        return entry, result.events

    def human_move(self, move: Move):
        with self.lock:
            return self._play(HUMAN, move)

    def bot_move(self) -> tuple[dict[str, Any], list[dict[str, Any]], Decision]:
        with self.lock:
            if self.state.over:
                raise IllegalMoveError("game is over")
            if self.state.to_move != BOT:
                raise NotYourTurnError("it is your turn")
            decision = self.bot.choose(self.state, self.rng)
            entry, events = self._play(BOT, decision.move)
            return entry, events, decision

    # ------------------------------------------------------------------ view
    def view(self) -> dict[str, Any]:
        s = self.state
        winner = None
        if s.over:
            winner = "draw" if s.winner == DRAW else ACTOR[s.winner]
        return {
            "id": self.id,
            "level": self.level,
            "bot": self.bot.name,
            "board": {
                "stones": list(s.stones),
                "ingots": list(s.ingots),
            },
            "scores": {"you": s.scores[HUMAN], "bot": s.scores[BOT]},
            "to_move": ACTOR[s.to_move],
            "legal_moves": [m.label for m in s.legal_moves()] if s.to_move == HUMAN else [],
            "target": s.target,
            "over": s.over,
            "winner": winner,
            "end_reason": s.end_reason,
            "history": self.history,
        }


class SessionStore:
    """Thread-safe, bounded, in-memory store (LRU eviction).

    Good enough for a class demo / short public deployment. Swapping in Redis
    later only requires re-implementing these three methods.
    """

    def __init__(self, capacity: int = 500) -> None:
        self.capacity = capacity
        self._games: OrderedDict[str, GameSession] = OrderedDict()
        self._lock = threading.Lock()

    def create(self, level: int, human_first: bool, target: int = DEFAULT_TARGET,
               seed: int | None = None) -> GameSession:
        game = GameSession(
            id=secrets.token_urlsafe(8),
            level=level,
            state=GameState.initial(first=HUMAN if human_first else BOT, target=target),
            bot=make_bot(level),
            rng=random.Random(seed),
        )
        with self._lock:
            self._games[game.id] = game
            while len(self._games) > self.capacity:
                self._games.popitem(last=False)
        return game

    def get(self, game_id: str) -> GameSession | None:
        with self._lock:
            game = self._games.get(game_id)
            if game:
                self._games.move_to_end(game_id)
            return game

    def delete(self, game_id: str) -> None:
        with self._lock:
            self._games.pop(game_id, None)

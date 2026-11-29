"""Bot-vs-bot tournament, for the "what we tried and learned" slides.

    python -m oanquan.tournament --games 100

Every pairing is played from both seats (half the games each player moves
first) so first-mover advantage cancels out.
"""

from __future__ import annotations

import argparse
import random
import time

from .bots import Bot, GreedyBot, MinimaxBot, RandomBot
from .engine import DRAW, GameState, apply_move


def play(a: Bot, b: Bot, first: int, rng: random.Random) -> tuple[int, GameState]:
    """Return (winner, final state); player 0 = ``a``, player 1 = ``b``."""
    state = GameState.initial(first=first)
    bots = (a, b)
    while not state.over:
        state = apply_move(state, bots[state.to_move].choose(state, rng).move).state
    return state.winner, state


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--games", type=int, default=60, help="games per pairing")
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--depths", type=int, nargs="*", default=[2, 4])
    args = ap.parse_args()

    rng = random.Random(args.seed)
    roster: list[Bot] = [RandomBot(), GreedyBot()] + [MinimaxBot(d) for d in args.depths]
    names = [b.name if not isinstance(b, MinimaxBot) else f"Minimax-{b.depth}" for b in roster]

    print(f"{'A':>11} vs {'B':<11}  A-win  draw  B-win  avg score A:B  avg turns   time")
    for i, a in enumerate(roster):
        for j, b in enumerate(roster):
            if j <= i:
                continue
            wins = [0, 0, 0]  # A, draw, B
            tot = [0, 0]
            turns = 0
            t0 = time.perf_counter()
            for g in range(args.games):
                w, st = play(a, b, first=g % 2, rng=rng)
                wins[0 if w == 0 else 1 if w == DRAW else 2] += 1
                tot[0] += st.scores[0]
                tot[1] += st.scores[1]
                turns += st.turn
            n = args.games
            print(f"{names[i]:>11} vs {names[j]:<11}  {wins[0]/n:5.0%} {wins[1]/n:5.0%} {wins[2]/n:6.0%}"
                  f"   {tot[0]/n:5.1f}:{tot[1]/n:<5.1f}   {turns/n:7.1f}  {time.perf_counter()-t0:5.1f}s")


if __name__ == "__main__":
    main()

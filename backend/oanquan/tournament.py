"""Bot-vs-bot tournament, for the "experiments" slides.

    python -m oanquan.tournament --games 40
    python -m oanquan.tournament --games 40 --csv results/tournament.csv

How the games are made (so the numbers can be defended in Q&A):

* **Seeded random openings.** Greedy and Minimax are deterministic (apart from
  rare tie-breaks), so two of them would replay the *same* game every time.
  Each game therefore starts with ``--opening`` uniformly random plies (default
  2), chosen by that game's seed. After the opening, the bots take over.
* **Same seeds for every matchup.** Game *g* always uses seed ``--seed + g``,
  whichever bots are playing. Every matchup faces the identical list of
  openings, so differences between rows come from the bots, not from luck.
* **Alternating first mover.** Even-numbered games: bot A moves first; odd:
  bot B moves first.

Extra columns, reported as context/caveats rather than hidden:

* ``distinct`` - how many of the N games were actually different move sequences.
* ``1st-mover won`` - share of games won by whoever moved first.
"""

from __future__ import annotations

import argparse
import csv
import random
import time

from .bots import Bot, GreedyBot, MinimaxBot, RandomBot
from .engine import DRAW, GameState, apply_move


def bot_name(b: Bot) -> str:
    return f"Minimax-{b.depth}" if isinstance(b, MinimaxBot) else b.name


def play(a: Bot, b: Bot, first: int, seed: int, opening: int = 2,
         target: int | None = None) -> tuple[int, GameState, tuple[str, ...]]:
    """Play one game. Player 0 = ``a``, player 1 = ``b``.

    Returns (winner, final state, move sequence). The first ``opening`` plies
    are random (drawn from ``seed``); the same seed gives the same opening.
    """
    rng = random.Random(seed)
    state = GameState.initial(first=first) if target is None else GameState.initial(first=first, target=target)
    bots = (a, b)
    moves: list[str] = []
    while not state.over:
        if len(moves) < opening:
            move = rng.choice(state.legal_moves())
        else:
            move = bots[state.to_move].choose(state, rng).move
        moves.append(f"{state.to_move}:{move.label}")
        state = apply_move(state, move).state
    return state.winner, state, tuple(moves)


def run_matchup(a: Bot, b: Bot, games: int, seed: int, opening: int) -> dict:
    wins = [0, 0, 0]  # A, draw, B
    tot = [0, 0]
    turns = 0
    first_mover_won = 0
    seqs: set[tuple[str, ...]] = set()
    t0 = time.perf_counter()
    for g in range(games):
        first = g % 2
        w, st, seq = play(a, b, first, seed + g, opening)
        wins[0 if w == 0 else 1 if w == DRAW else 2] += 1
        first_mover_won += int(w == first)
        tot[0] += st.scores[0]
        tot[1] += st.scores[1]
        turns += st.turn
        seqs.add(seq)
    n = games
    return {
        "A": bot_name(a), "B": bot_name(b), "games": n,
        "A_win": wins[0] / n, "draw": wins[1] / n, "B_win": wins[2] / n,
        "avg_score_A": tot[0] / n, "avg_score_B": tot[1] / n,
        "avg_plies": turns / n, "distinct": len(seqs),
        "first_mover_won": first_mover_won / n,
        "seconds": time.perf_counter() - t0,
    }


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--games", type=int, default=40, help="games per matchup")
    ap.add_argument("--seed", type=int, default=2026, help="game g uses seed SEED+g (same for every matchup)")
    ap.add_argument("--opening", type=int, default=2, help="random plies at the start of each game (0 = none)")
    ap.add_argument("--depths", type=int, nargs="*", default=[2, 4, 6], help="Minimax depths to include")
    ap.add_argument("--csv", help="also write the table to this CSV file")
    ap.add_argument("--png", help="also draw a win-rate heatmap to this PNG file (needs matplotlib)")
    args = ap.parse_args()

    roster: list[Bot] = [RandomBot(), GreedyBot()] + [MinimaxBot(d) for d in args.depths]
    rows = []
    print(f"{args.games} games per matchup, {args.opening} random opening plies, seeds {args.seed}..{args.seed + args.games - 1}\n")
    print(f"{'A':>10} vs {'B':<10}  A-win  draw  B-win  avg score A:B  avg plies  distinct  1st-mover won   time")
    for i, a in enumerate(roster):
        for b in roster[i + 1:]:
            r = run_matchup(a, b, args.games, args.seed, args.opening)
            rows.append(r)
            print(f"{r['A']:>10} vs {r['B']:<10}  {r['A_win']:5.0%} {r['draw']:5.0%} {r['B_win']:6.0%}"
                  f"   {r['avg_score_A']:5.1f}:{r['avg_score_B']:<5.1f}   {r['avg_plies']:7.1f}"
                  f"   {r['distinct']:3d}/{r['games']:<3d}  {r['first_mover_won']:9.0%}   {r['seconds']:5.1f}s")
    if args.csv:
        with open(args.csv, "w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=list(rows[0]))
            w.writeheader()
            w.writerows(rows)
        print(f"\nwrote {args.csv}")
    if args.png:
        heatmap([bot_name(b) for b in roster], rows, args.png, args.games)


def heatmap(names: list[str], rows: list[dict], path: str, games: int) -> None:
    """Cell (row r, column c) = how often bot r beat bot c. Draws count as half."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.colors import LinearSegmentedColormap

    k = len(names)
    m = [[None] * k for _ in range(k)]
    for r in rows:
        i, j = names.index(r["A"]), names.index(r["B"])
        m[i][j] = r["A_win"] + r["draw"] / 2
        m[j][i] = r["B_win"] + r["draw"] / 2
    ramp = LinearSegmentedColormap.from_list("blue", ["#f4f9ff", "#9dc8f7", "#338ced", "#1757ac", "#0e3d7e"])
    fig, ax = plt.subplots(figsize=(7.2, 6))
    data = [[float("nan") if v is None else 100 * v for v in row] for row in m]
    ax.imshow(data, cmap=ramp, vmin=0, vmax=100)
    for i in range(k):
        for j in range(k):
            if m[i][j] is None:
                ax.text(j, i, "–", ha="center", va="center", color="#666666")
            else:
                v = 100 * m[i][j]
                ax.text(j, i, f"{v:.0f}%", ha="center", va="center", fontsize=12,
                        color="#ffffff" if v >= 55 else "#191919")
    ax.set_xticks(range(k), names, rotation=30, ha="right")
    ax.set_yticks(range(k), names)
    ax.set_xlabel("...against this bot")
    ax.set_ylabel("How often this bot wins...")
    ax.set_title(f"Bot vs bot win rate ({games} games per pair, draws = ½)", loc="left", fontweight="bold")
    for side in ax.spines.values():
        side.set_visible(False)
    fig.tight_layout()
    fig.savefig(path, dpi=200)
    print(f"wrote {path}")


if __name__ == "__main__":
    main()

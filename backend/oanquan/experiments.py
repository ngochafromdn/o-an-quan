"""Small, presentation-sized experiments.

    python -m oanquan.experiments depth   [--games 40] [--plain-max 5]
    python -m oanquan.experiments agree   [--games 30]
    python -m oanquan.experiments clinch  [--games 100]
    python -m oanquan.experiments all

Every command prints a table, writes a CSV and (if matplotlib is installed) a
PNG into ``--out`` (default ``results/``). Games use the same seeded random
openings as ``oanquan.tournament`` (game g uses seed SEED+g).

depth  - How much does looking further ahead help, and what does it cost?
         (a) Minimax-d vs a fixed opponent for d = 1..6: win rate.
         (b) Positions examined per decision, with and without alpha-beta
             pruning, on the same sample of positions. Both versions pick the
             same move; pruning only skips work.
agree  - How often do Greedy (one-step best response) and Minimax-6 (6-ply
         backward induction) pick the same move? Broken down by situation:
         what is on offer this turn (nothing / small capture / Quan capture)
         and how far into the game we are.
clinch - Is "first to 40 wins" a safe simplification? Play with no target
         (traditional ending only) and check whether the first player to reach
         40 still ends up winning.
"""

from __future__ import annotations

import argparse
import csv
import os
import random
import time

from .bots import GreedyBot, MinimaxBot, RandomBot
from .engine import QUAN_VALUE, GameState, apply_move
from .tournament import bot_name, play

BLUE, ORANGE = "#257de0", "#f47230"       # validated categorical slots 1 and 2
INK, INK2, GRID = "#191919", "#666666", "#e6e6e6"


# --------------------------------------------------------------- helpers
def write_csv(path: str, rows: list[dict]) -> None:
    with open(path, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    print(f"wrote {path}")


def plt_or_none():
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError:  # pragma: no cover
        print("(matplotlib not installed: skipping the figure)")
        return None
    plt.rcParams.update({
        "font.size": 12, "axes.edgecolor": INK2, "axes.labelcolor": INK, "xtick.color": INK2,
        "ytick.color": INK2, "axes.spines.top": False, "axes.spines.right": False,
        "axes.grid": True, "grid.color": GRID, "grid.linewidth": 0.8, "axes.axisbelow": True,
        "axes.titleweight": "bold", "axes.titlesize": 13, "axes.titlelocation": "left",
    })
    return plt


def sample_positions(n: int, seed: int) -> list[GameState]:
    """Mid-game positions: 2-10 random plies from the start (same for every run)."""
    rng = random.Random(seed)
    out: list[GameState] = []
    while len(out) < n:
        s = GameState.initial(first=rng.randint(0, 1))
        for _ in range(rng.randint(2, 10)):
            if s.over:
                break
            s = apply_move(s, rng.choice(s.legal_moves())).state
        if not s.over:
            out.append(s)
    return out


def points_on_board(s: GameState) -> int:
    return sum(s.stones) + QUAN_VALUE * sum(s.ingots)


# --------------------------------------------------------------- depth
def exp_depth(args) -> None:
    opp = GreedyBot() if args.opponent == "greedy" else MinimaxBot(6)
    rows = []
    print(f"\n(a) Minimax-d vs {bot_name(opp)}: {args.games} games each, same seeds, alternating first mover")
    for d in range(1, 7):
        bot = MinimaxBot(d)
        wins = margin = 0
        for g in range(args.games):
            w, st, _ = play(bot, opp, g % 2, args.seed + g, args.opening)
            wins += int(w == 0)
            margin += st.scores[0] - st.scores[1]
        rows.append({"depth": d, "win_rate": wins / args.games, "avg_margin": margin / args.games})
        print(f"  depth {d}: win rate {wins / args.games:5.0%}   avg final margin {margin / args.games:+6.1f}")
    write_csv(os.path.join(args.out, "depth_strength.csv"), rows)

    print(f"\n(b) positions examined per decision ({args.positions} sample positions)")
    positions = sample_positions(args.positions, args.seed)
    cost = []
    for d in range(1, 7):
        row = {"depth": d}
        for prune in (True, False):
            if not prune and d > args.plain_max:
                row["plain"] = ""
                continue
            bot = MinimaxBot(d, prune=prune)
            total, t0 = 0, time.perf_counter()
            for s in positions:
                bot.choose(s, random.Random(0))
                total += bot.nodes
            row["alpha_beta" if prune else "plain"] = total / len(positions)
            row["sec_" + ("ab" if prune else "plain")] = (time.perf_counter() - t0) / len(positions)
        cost.append(row)
        plain = f"{row['plain']:>10.0f}" if row["plain"] != "" else "   (skipped)"
        print(f"  depth {d}: alpha-beta {row['alpha_beta']:>9.0f}   plain minimax {plain}")
    write_csv(os.path.join(args.out, "depth_cost.csv"), cost)
    plot_depth(rows, cost, bot_name(opp), args.out)


def plot_depth(rows: list[dict], cost: list[dict], opp_name: str, out: str) -> None:
    plt = plt_or_none()
    if not plt:
        return
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11, 4.4))
    ds = [r["depth"] for r in rows]
    ax1.plot(ds, [100 * r["win_rate"] for r in rows], color=BLUE, lw=2, marker="o", ms=8)
    ax1.set(xlabel="Look-ahead depth (plies)", ylabel="Win rate (%)", ylim=(-3, 103), xticks=ds,
            title=f"Strength: Minimax-d vs {opp_name}")
    pl = [(r["depth"], float(r["plain"])) for r in cost if r["plain"] not in ("", None)]
    ax2.plot([p[0] for p in pl], [p[1] for p in pl], color=ORANGE, lw=2, marker="o", ms=8,
             label="Plain backward induction")
    ax2.plot([r["depth"] for r in cost], [float(r["alpha_beta"]) for r in cost], color=BLUE, lw=2, marker="o",
             ms=8, label="With alpha-beta pruning")
    ax2.set_yscale("log")
    ax2.set(xlabel="Look-ahead depth (plies)", ylabel="Positions examined per move (log)",
            xticks=ds, title="Cost: same answer, less work with pruning")
    ax2.legend(frameon=False, loc="upper left")
    fig.tight_layout()
    path = os.path.join(out, "depth.png")
    fig.savefig(path, dpi=200)
    print(f"wrote {path}")


# --------------------------------------------------------------- agree
def situation(gains: list[int], ingot_moves: bool) -> str:
    best = max(gains)
    if ingot_moves:
        return "Quan capture available"
    if best == 0:
        return "No capture available"
    return "Small capture available"


def phase(s: GameState) -> str:
    p = points_on_board(s)
    return "Early (≥50 pts on board)" if p >= 50 else "Middle (25–49)" if p >= 25 else "Late (<25)"


def exp_agree(args) -> None:
    greedy, mm = GreedyBot(), MinimaxBot(6)
    records = []
    t0 = time.perf_counter()
    for g in range(args.games):
        # positions that arise in Greedy-vs-Minimax-6 games (both seats)
        rng = random.Random(args.seed + g)
        s = GameState.initial(first=g % 2)
        bots = (greedy, mm)
        ply = 0
        while not s.over:
            legal = s.legal_moves()
            if ply >= args.opening and len(legal) > 1:
                results = {m.label: apply_move(s, m) for m in legal}
                gains = [r.gained for r in results.values()]
                ingot = any(any(e["type"] == "capture" and e["ingot"] for e in r.events) for r in results.values())
                gbest = max(gains)
                g_set = {k for k, r in results.items() if r.gained == gbest}
                opts = mm.choose(s, random.Random(0)).options
                mbest = max(o.value for o in opts)
                m_set = {o.move for o in opts if abs(o.value - mbest) < 1e-9}
                records.append({"game": g, "ply": ply, "situation": situation(gains, ingot), "phase": phase(s),
                                "agree": int(bool(g_set & m_set)),
                                # no capture anywhere -> Greedy likes every move equally,
                                # so "agreement" would be automatic; reported separately
                                "greedy_indifferent": int(gbest == 0), "greedy": "/".join(sorted(g_set)),
                                "minimax6": "/".join(sorted(m_set))})
            move = rng.choice(legal) if ply < args.opening else bots[s.to_move].choose(s, rng).move
            s = apply_move(s, move).state
            ply += 1
    print(f"\n{len(records)} decisions (positions with ≥2 legal moves) from {args.games} games, "
          f"{time.perf_counter() - t0:.0f}s")
    write_csv(os.path.join(args.out, "agreement_positions.csv"), records)
    if not records:
        return

    indiff = [r for r in records if r["greedy_indifferent"]]
    records_all, records = records, [r for r in records if not r["greedy_indifferent"]]
    print(f"  {len(indiff)} decisions had no capture available (Greedy indifferent): excluded below")

    def table(key, order):
        out = []
        for k in order:
            rs = [r for r in records if r[key] == k]
            if rs:
                out.append({"group": k, "n": len(rs), "agree_rate": sum(r["agree"] for r in rs) / len(rs)})
        return out

    overall = sum(r["agree"] for r in records) / len(records)
    by_sit = table("situation", ["Small capture available", "Quan capture available"])
    by_phase = table("phase", ["Early (≥50 pts on board)", "Middle (25–49)", "Late (<25)"])
    print(f"  overall agreement (capture available, n={len(records)}): {overall:.0%}")
    for name, t in (("by situation", by_sit), ("by game phase", by_phase)):
        print(f"  {name}:")
        for r in t:
            print(f"    {r['group']:<28} {r['agree_rate']:5.0%}   (n={r['n']})")
    write_csv(os.path.join(args.out, "agreement_summary.csv"),
              [{"breakdown": "overall", "group": "all", "n": len(records), "agree_rate": overall}]
              + [{"breakdown": "situation", **r} for r in by_sit] + [{"breakdown": "phase", **r} for r in by_phase])

    plot_agree(by_sit, by_phase, overall, args.out)


def plot_agree(by_sit: list[dict], by_phase: list[dict], overall: float, out: str) -> None:
    plt = plt_or_none()
    if not plt:
        return
    fig, axes = plt.subplots(1, 2, figsize=(11, 4.2), sharex=True)
    for ax, t, title in ((axes[0], by_sit, "By what is on offer this turn"), (axes[1], by_phase, "By game phase")):
        labels = [f"{r['group']}\n(n={r['n']})" for r in t][::-1]
        vals = [100 * r["agree_rate"] for r in t][::-1]
        ax.barh(labels, vals, color=BLUE, height=0.55)
        for y, v in enumerate(vals):
            ax.text(v + 1.5, y, f"{v:.0f}%", va="center", color=INK)
        ax.set(xlim=(0, 110), title=title, xlabel="Same move chosen (%)")
        ax.grid(axis="y", visible=False)
    fig.suptitle(f"When a capture is on offer, Greedy and 6-ply backward induction agree {overall:.0%} of the time",
                 x=0.01, ha="left", fontweight="bold")
    fig.tight_layout()
    path = os.path.join(out, "agreement.png")
    fig.savefig(path, dpi=200)
    print(f"wrote {path}")


# --------------------------------------------------------------- clinch
def exp_clinch(args) -> None:
    """Play to the traditional ending (no target) and compare."""
    pairs = [(RandomBot(), GreedyBot()), (GreedyBot(), MinimaxBot(2)), (MinimaxBot(2), MinimaxBot(4))]
    rows = []
    print(f"\nTraditional ending only (no 40-point target), {args.games} games per matchup")
    for a, b in pairs:
        reached = same = 0
        for g in range(args.games):
            rng = random.Random(args.seed + g)
            s = GameState.initial(first=g % 2, target=10_000)  # target never reached
            first40 = None
            ply = 0
            while not s.over:
                m = rng.choice(s.legal_moves()) if ply < args.opening else (a, b)[s.to_move].choose(s, rng).move
                s = apply_move(s, m).state
                ply += 1
                if first40 is None:
                    for p in (0, 1):
                        if s.scores[p] >= 40:
                            first40 = p
            if first40 is not None:
                reached += 1
                same += int(s.winner == first40)
        row = {"matchup": f"{bot_name(a)} vs {bot_name(b)}", "games": args.games,
               "someone_reached_40": reached, "first_to_40_also_won": same}
        rows.append(row)
        print(f"  {row['matchup']:<22} someone reached 40 in {reached}/{args.games};"
              f" that player also won the traditional game in {same}/{reached}")
    write_csv(os.path.join(args.out, "clinch.csv"), rows)


# --------------------------------------------------------------- main
def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("experiment", choices=["depth", "agree", "clinch", "all"])
    ap.add_argument("--games", type=int, default=40)
    ap.add_argument("--seed", type=int, default=2026)
    ap.add_argument("--opening", type=int, default=2, help="random plies at the start of each game")
    ap.add_argument("--opponent", choices=["greedy", "minimax6"], default="minimax6",
                    help="fixed opponent for the depth experiment")
    ap.add_argument("--positions", type=int, default=10, help="sample positions for the cost measurement")
    ap.add_argument("--plain-max", type=int, default=5, help="deepest plain-minimax run (it gets slow)")
    ap.add_argument("--out", default="results")
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)
    todo = ["depth", "agree", "clinch"] if args.experiment == "all" else [args.experiment]
    for name in todo:
        {"depth": exp_depth, "agree": exp_agree, "clinch": exp_clinch}[name](args)


if __name__ == "__main__":
    main()

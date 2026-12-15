<div align="center">

# Ô Ăn Quan: Vietnamese Mancala


<img src="docs/media/intro.gif" alt="Start screen with bamboo and a golden board, then entering a Level 3 game" width="760">

### ▶ [Play now: ngochafromdn.github.io/o-an-quan](https://ngochafromdn.github.io/o-an-quan/)

<sub>Python · FastAPI · hand-drawn SVG · synthesised đàn tranh &amp; sáo trúc soundtrack</sub>

</div>

---

## Gameplay

Pick one of your pits and a direction. A hand sows the gold nuggets one by one, chains into the next pit, and captures. Captured gold flies to your score. Then the bot thinks, and its **reasoning panel** shows how it scored every option.

<p align="center">
  <img src="docs/media/turn.gif" alt="A full turn: sowing, a capture, then the minimax bot's move and its evaluation of each option" width="780">
</p>

Reach 40 points first and the ingots rain down.

<p align="center">
  <img src="docs/media/win.gif" alt="Winning screen with falling gold nuggets and ingots" width="760">
  <br><sub>Recorded with the target lowered to 12 points so the clip stays short.</sub>
</p>

New players get an animated **How to play** tutorial the first time they pick a level. It plays real moves on the board with captions at each step, and they can reopen it anytime from the menu or the **?** button in a game.

| Level | Bot | How it decides |
|---|---|---|
| 1 (Easy) | Random | Any legal move, uniformly (a mixed strategy) |
| 2 (Medium) | Greedy | The move that scores the most points this turn (a one-step best response) |
| 3 (Hard) | Minimax | Backward induction 6 plies deep with alpha-beta pruning |

## Play online

**[ngochafromdn.github.io/o-an-quan](https://ngochafromdn.github.io/o-an-quan/)**: always on, nothing to install, works on phones.

GitHub Pages only serves static files, so there the browser runs the Python game code itself ([Pyodide](https://pyodide.org), in a Web Worker). The first visit downloads Python, which takes a few seconds; after that it is cached. `backend/oanquan/web.py` answers the same routes as the FastAPI server, so the frontend is identical in both modes. Every push to `main` re-deploys (`.github/workflows/pages.yml`, after the tests pass).

## Run the server version on GitHub Codespaces

1. On this repo's GitHub page click **Code → Codespaces → Create codespace on main**.
2. Wait about 1–2 minutes. Dependencies install and the game server **starts by itself**.
3. A browser tab with the game opens automatically. If it doesn't, open the **Ports** tab and click the 🌐 next to port 8000.
4. To share with classmates: in **Ports**, right-click port 8000 → **Port Visibility → Public**, then copy the link.

If the server isn't running, type in the terminal:
`cd backend && uvicorn oanquan.api:app --host 0.0.0.0 --port 8000`

## Run it on your own computer

```bash
cd backend
pip install -r requirements.txt
uvicorn oanquan.api:app --reload
```

Open **http://localhost:8000**. The API docs are at http://localhost:8000/docs.

## Test & experiment

```bash
cd backend
pytest -q                                          # rules, bots, API
python -m oanquan.tournament --games 40 --png results/tournament.png   # bot-vs-bot win rates
python -m oanquan.experiments depth                # look-ahead depth vs strength & cost
python -m oanquan.experiments agree                # when do Greedy and Minimax-6 disagree?
python -m oanquan.experiments clinch               # is "first to 40" a safe simplification?
```

Every game in the tournament and experiments starts with 2 random moves chosen by
the game's seed (game *g* uses seed 2026+*g*), and every matchup uses the same seeds.
Without this, the deterministic bots would replay the same game over and over.

## Layout

```
backend/
  oanquan/engine.py      pure rules + event trace (no framework imports)
  oanquan/bots.py        Level 1 Random · Level 2 Greedy · Level 3 Minimax (6-ply α-β)
  oanquan/session.py     turn enforcement, history, in-memory store
  oanquan/api.py         FastAPI routes; also serves ../frontend
  oanquan/tournament.py  strategy comparison (seeded random openings)
  oanquan/experiments.py depth / agreement / 40-point experiments + figures
  tests/
frontend/
  index.html, styles.css
  js/art.js              all artwork as SVG (nugget, ingot, hand, arrows, bamboo…)
  js/board.js            board view
  js/main.js             screens, turn loop, animation replay
  js/sound.js            synthesised audio: countryside music, rustles, chimes
docs/DESIGN.md           requirements → tech choice → architecture → API → bots → tests
```

During a game, the **Bot reasoning** panel shows the bot's value for each of its
options (probability, points this turn, or minimax value). It's useful for explaining
decisions in the presentation.

**Sound:** all audio is synthesised with the Web Audio API (no audio files): đàn tranh + sáo trúc countryside music with birdsong, rustles as the hand moves, stone drops, "tinh tinh" chimes on captures and wins. Toggle music and effects with the two round buttons.

**Presenting the bot?** Players only see Easy / Medium / Hard. Open the game with `?coach` at the end of the URL (e.g. `http://localhost:8000/?coach`) to show the **Bot reasoning** panel with the bot's score for every option.

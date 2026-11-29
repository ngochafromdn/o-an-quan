# Ô Ăn Quan: Vietnamese Mancala vs. a Strategic Bot

Python (FastAPI) backend with a pure rules engine and three bot levels, plus a
hand-drawn SVG frontend in jade & gold. Built for the CAM688 final project.

![levels](https://img.shields.io/badge/bots-Random%20·%20Greedy%20·%20Minimax-d9a21b)

## Play online (GitHub Codespaces, nothing to install)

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
pytest -q                                  # rules, bots, API
python -m oanquan.tournament --games 100   # bot-vs-bot win-rate matrix
```

## Layout

```
backend/
  oanquan/engine.py      pure rules + event trace (no framework imports)
  oanquan/bots.py        Level 1 Random · Level 2 Greedy · Level 3 Minimax (6-ply α-β)
  oanquan/session.py     turn enforcement, history, in-memory store
  oanquan/api.py         FastAPI routes; also serves ../frontend
  oanquan/tournament.py  strategy comparison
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

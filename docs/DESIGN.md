# Ô Ăn Quan: Software Design

This document follows a standard design procedure: requirements, then technology
choice, architecture, detailed design, verification, and deployment. Each decision
comes with its reason so the team can defend it in Q&A.

---

## 1. Requirements

### 1.1 From the course brief (CAM688 final project)
| # | Requirement | How it is met |
|---|---|---|
| C1 | A bot that makes *strategic* decisions | 3 bot levels, increasingly strategic (§5.3) |
| C2 | Simplifications stated clearly | §2 lists every rule choice |
| C3 | Link to ≥1 course concept | Mixed strategy (L1), best response (L2), backward induction / minimax (L3) |
| C4 | Demo where the audience can follow state, choices and the bot's decisions | Animated board, history log, **live "Bot reasoning" panel** with a value for every option |
| C5 | Bonus: compare strategies / experiments | `oanquan.tournament` (win-rate matrix) and `oanquan.experiments` (depth, agreement, 40-point check) |

### 1.2 From the team plan
* 2 players, human vs. bot; the human picks who moves first.
* First to **40** points wins.
* Action = (Dân pit 1–5, direction L/R): at most 10 options, labelled `L1…L5, R1…R5`.
* Screens: Start → Instructions / Level N → choose turn order → Play → Win/Lose → Start/Quit.
* Hand image hovers over the active pit, and one nugget drops per position passed.
* History entries look like `You: L3, +6` / `Bot: R2, +12`.
* Green & gold theme. Assets: gold nugget (1 pt), gold ingot (10 pt Quan), hand, left/right arrows.
* Local app that can also be deployed briefly so classmates can try it.

### 1.3 Non-functional
* **Correctness first**: the rules live in exactly one place.
* **Explainability**: every bot move returns its reasoning.
* **Low friction**: one `pip install`, one command, no JS build step.
* Runs on a laptop; bot replies in < 1 s.

---

## 2. Rules as implemented (formal spec)

Ring of 12 positions, indexed counter-clockwise on screen:

```
          bot  5    4    3    2    1         (bot's pit numbers, from its own left)
             [11] [10] [ 9] [ 8] [ 7]
   ( 0 )                                ( 6 )
   Quan      [ 1] [ 2] [ 3] [ 4] [ 5]   Quan
          you  1    2    3    4    5
```

* `R` (counter-clockwise) = index +1, `L` (clockwise) = index −1.
  For you, ← moves left. For the bot, `L` moves to *its* left.
* Start: 5 nuggets per Dân pit; each Quan holds one ingot worth 10.
* **Sow**: pick up every nugget in your chosen non-empty pit and drop one in each following position (Quan included).
* After the last drop at *i* (direction *d*):
  1. **Eat**: if *i+d* is empty and *i+2d* is not, capture *i+2d*. Repeat for *i+4d*, *i+6d*, … while the pattern (empty, non-empty) holds. A Quan, ingot included, can be eaten.
  2. **Stop**: if *i+d* is a Quan (empty or not), or *i+d* and *i+2d* are both empty.
  3. **Continue**: if *i+d* is a non-empty Dân pit, pick it up and keep sowing in the same direction, then go back to step 1.
  A Quan can be *captured*, but it never acts as the empty gap of a capture
  (traditional rule; `engine.STOP_AT_ANY_QUAN = False` restores the older variant).
* **End of game**
  * A player reaches the target (40) → that player wins immediately.
  * Both Quan positions are empty → each player collects their own row, and the higher score wins.
  * The player to move has an empty row → they pay 5 points to put 1 nugget in each of their pits. If their score is < 5 the game ends with a row sweep. *(This simplifies the traditional "borrowing" rule.)*
  * Safety valve: 400 turns, then compare scores.
* Total points on the board are 50 + 20 = 70, so 40 is a strict majority.

---

## 3. Technology choices

### 3.1 Backend: **Python 3.11+ with FastAPI** (your preference was Python)
| Option | Verdict |
|---|---|
| **FastAPI** ✅ | Type hints become request validation (Pydantic), and it generates OpenAPI docs at `/docs` for free. Small, modern, and serves the static frontend from the same process. |
| Flask | Fine, but validation and API docs are manual. |
| Django | Too heavy: we need neither an ORM nor an admin site. |
| Pygame (desktop) | Can't be deployed for classmates to try in a browser. |

The **engine and bots are plain Python with no framework imports**. The tournament
script, the tests and a possible notebook analysis all reuse them directly.

### 3.2 Frontend: **HTML + CSS + vanilla JavaScript (ES modules) + inline SVG**
| Option | Verdict |
|---|---|
| **Vanilla JS + SVG** ✅ | No build step and no `node_modules`. FastAPI serves the files directly. SVG gives resolution-independent gold art with gradients and filters. CSS transitions plus the Web Animations API cover the hand and flying nuggets. |
| React/Vue + Vite | Nice for big UIs, but this app has ~5 screens and one board. A bundler would add a toolchain and a second dev server for little gain. |
| Canvas / Phaser | Great for sprite games, but it loses DOM accessibility and CSS styling, and needs bitmap assets. |

All artwork (nugget, ingot, hand with áo-dài sleeve, arrows, bamboo, a Đông Sơn
bronze-drum star watermark) is **drawn in SVG code** (`frontend/js/art.js`), so there
are no third-party image licences to worry about.

---

## 4. Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[main.js<br/>screens + turn loop] --> BV[board.js<br/>SVG view]
    UI --> API[api.js<br/>fetch client]
    BV --- ART[art.js<br/>SVG assets]
  end
  API -- JSON / HTTP --> R
  subgraph Python
    R[api.py<br/>FastAPI routes + Pydantic] --> S[session.py<br/>turns, history, store]
    S --> E[engine.py<br/>pure rules]
    S --> B[bots.py<br/>Random / Greedy / Minimax]
    B --> E
    T[tournament.py] --> B
  end
```

**Key decisions**

1. **Server-authoritative.** The browser never applies rules. It sends an *intent*
   (`pit`, `direction`) and receives the new state, so a bug in one language can't
   desync the board.
2. **Event trace for animation.** `apply_move` returns an ordered list of events
   (`pickup`, `drop`, `capture`, `stop`, `reseed`, `sweep`, `game_over`). The frontend
   replays them one by one (hand moves, nugget drops, captured gold flies to the score
   box), then **reconciles** with the authoritative state. The animation is exactly what
   the engine computed.
3. **Immutable state.** `GameState` is a frozen dataclass. Minimax can branch freely
   without copy/undo bugs.
4. **Strategy pattern for bots.** Every bot has `choose(state, rng) → Decision(move,
   options, metric, explanation)`. Adding a "Level 4" takes one class.
5. **Separate bot endpoint.** The bot moves via its own `POST …/bot-move`, which the UI
   calls after the human's animation finishes. Turn pacing stays in the UI and the server
   stays simple.

---

## 5. Detailed design

### 5.1 Modules
| File | Responsibility | Depends on |
|---|---|---|
| `backend/oanquan/engine.py` | Board model, legal moves, sowing/capture, end conditions, event trace | stdlib only |
| `backend/oanquan/bots.py` | `RandomBot`, `GreedyBot`, `MinimaxBot`, `make_bot`, `LEVELS` | engine |
| `backend/oanquan/session.py` | `GameSession` (turn enforcement, history, lock), `SessionStore` (bounded LRU) | engine, bots |
| `backend/oanquan/api.py` | HTTP routes, schemas, error mapping, static hosting | session |
| `backend/oanquan/tournament.py` | Bot-vs-bot experiments | engine, bots |
| `frontend/js/art.js` | SVG `<defs>`: gradients, symbols | – |
| `frontend/js/board.js` | Board geometry, stone layout, hand, arrows, click hit-testing | art |
| `backend/oanquan/tutorial.py` | Hand-picked tutorial positions; events come from the engine | engine |
| `frontend/js/tutorial.js` | Animated How-to-play steps replayed on a second `BoardView` | api, board |
| `frontend/js/main.js` | Screen state machine, turn loop, event replay, history, reasoning panel | api, board, art |

### 5.2 REST API
| Method & path | Body | Returns | Errors |
|---|---|---|---|
| `GET /api/levels` | – | level → bot name, blurb | |
| `GET /api/tutorial` | – | 7 tutorial positions with engine-computed event traces | |
| `POST /api/games` | `{level: 1-3, human_first, target?, seed?}` | game view (201) | 422 bad input |
| `GET /api/games/{id}` | – | game view | 404 |
| `POST /api/games/{id}/moves` | `{pit: 1-5, direction: "L"\|"R"}` | `TurnResponse` | 404, 409 not your turn, 422 illegal |
| `POST /api/games/{id}/bot-move` | – | `TurnResponse` + `reasoning` | 404, 409, 422 |
| `DELETE /api/games/{id}` | – | 204 | |

`TurnResponse = {actor, move, entry, events[], reasoning?, game}`.
`reasoning = {metric, explanation, chosen, options:[{move, value}]}`.

### 5.3 Bot strategies & course concepts
| Level | Bot | Decision rule | Course concept |
|---|---|---|---|
| 1 | Random | Uniform over legal moves | Mixed strategy (and a baseline) |
| 2 | Greedy | `argmax` of own points gained this turn | Myopic best response |
| 3 | Minimax | 6-ply minimax with alpha-beta, eval = my score − your score (±1000 if the game is decided) | Extensive-form game with perfect information → **backward induction**. The value shown is the subgame-perfect value of the truncated tree. |

Why depth 6? Alpha-beta with greedy move ordering searches roughly 5–10k positions in
< 0.1 s. Deeper is possible but slows the demo for little gain.

Talking point for the presentation: Greedy grabs nuggets that open a capture for you.
Minimax sees your reply, so it often picks a move with a *lower* immediate gain. The
reasoning panel shows this live.

### 5.4 Frontend screen state machine
```
start ──Instructions──▶ instructions ──Back──▶ start
  │  └──Quit──▶ quit ──Back──▶ start
  └──Level N──▶ order ──Go first/second──▶ play ──game over──▶ overlay(You win / You lose)
                                              └─Quit─▶ start          ├─Play again─▶ start
                                                                      └─Quit─▶ quit
```
Turn loop inside `play`: *your turn* (selectable pits glow → click pit → arrows → POST move
→ replay events) → *bot turn* ("thinking…" → POST bot-move → show chosen pit & arrow →
replay) → repeat until `game.over`.

---

## 6. Verification
* `backend/tests/test_engine.py`: sowing, wrap-around, chain captures (including a Quan),
  continue-sowing, stop rules, target win, reseed, game end, and a property test that
  **points are conserved** over 200 random games.
* `backend/tests/test_bots_api.py`: greedy picks the biggest capture, minimax takes a
  winning move, bots always return legal moves, full API flow, validation and turn
  enforcement, static hosting.
* Browser check with Playwright: a full game played through the UI, game-over overlay,
  phone viewport with no horizontal scroll, no console errors.

## 7. Deployment
* **GitHub Pages (always-on public link):** Pages serves only static files, so the
  same Python package runs in the player's browser with Pyodide inside a Web
  Worker (`frontend/js/pyworker.js`), which keeps the UI smooth while the Hard bot
  searches. `oanquan/web.py` answers the same routes as `api.py` (JSON in, JSON
  out) and `frontend/js/api.js` picks the transport: HTTP when `api/health`
  answers, otherwise the worker. `scripts/build_pages.sh` copies the frontend and
  the game modules into `_site/`; `.github/workflows/pages.yml` runs the tests and
  deploys on every push to `main`. Trade-off: the first visit downloads Python
  (~10 MB, cached afterwards); games live in the tab, so a reload starts fresh.
* **Local:** `uvicorn oanquan.api:app` from `backend/`, then open http://localhost:8000.
* **Temporary public demo:** any service that runs a Python web process (Render,
  Railway, Fly.io) with start command
  `uvicorn oanquan.api:app --host 0.0.0.0 --port $PORT`, root directory `backend`.
  Sessions live in memory (bounded LRU of 500), so run **one** process.
  For several processes, swap `SessionStore` for Redis; nothing else changes.

## 8. Possible extensions
* Traditional "borrowing" rule when a row is empty and you can't afford a reseed.
* "Quan non" rule (a young Quan with few stones can't be captured).
* Level 4: Monte-Carlo tree search, or a deeper search with a learned evaluation.
* Replay export (JSON of the event traces) to make demo videos.

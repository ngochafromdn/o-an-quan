import random

from fastapi.testclient import TestClient

from oanquan.api import app
from oanquan.bots import GreedyBot, MinimaxBot, RandomBot
from oanquan.engine import Direction, GameState, Move, apply_move

client = TestClient(app)


def test_greedy_takes_the_biggest_capture():
    # R1 eats idx4 (4) and the right quan (10+2); everything else gains less.
    s = GameState((0, 1, 0, 0, 4, 0, 2, 9, 0, 0, 0, 0), (True, True), (0, 0), 0)
    d = GreedyBot().choose(s, random.Random(0))
    assert d.move == Move(1, Direction.R)
    assert max(o.value for o in d.options) == 16


def test_minimax_never_worse_than_greedy_on_immediate_wins():
    s = GameState((0, 1, 0, 0, 4, 0, 2, 9, 0, 0, 0, 0), (True, True), (30, 0), 0)
    d = MinimaxBot(depth=3).choose(s, random.Random(0))
    assert apply_move(s, d.move).state.winner == 0


def test_bots_always_return_legal_moves():
    rng = random.Random(1)
    for bot in (RandomBot(), GreedyBot(), MinimaxBot(2)):
        s = GameState.initial()
        for _ in range(30):
            if s.over:
                break
            d = bot.choose(s, rng)
            assert d.move in s.legal_moves()
            assert len(d.options) == len(s.legal_moves())
            s = apply_move(s, d.move).state


def test_api_full_flow():
    r = client.post("/api/games", json={"level": 2, "human_first": True, "seed": 3})
    assert r.status_code == 201
    g = r.json()
    assert g["to_move"] == "you" and len(g["legal_moves"]) == 10

    # bot cannot move on the human's turn
    assert client.post(f"/api/games/{g['id']}/bot-move").status_code == 409

    r = client.post(f"/api/games/{g['id']}/moves", json={"pit": 3, "direction": "L"})
    assert r.status_code == 200
    body = r.json()
    assert body["move"] == "L3" and body["events"][0]["type"] == "pickup"
    assert body["game"]["history"][0]["actor"] == "you"

    if not body["game"]["over"]:
        r = client.post(f"/api/games/{g['id']}/bot-move")
        assert r.status_code == 200
        assert r.json()["reasoning"]["chosen"] == r.json()["move"]


def test_api_validation():
    assert client.post("/api/games", json={"level": 9}).status_code == 422
    g = client.post("/api/games", json={"level": 1}).json()
    assert client.post(f"/api/games/{g['id']}/moves", json={"pit": 0, "direction": "L"}).status_code == 422
    assert client.get("/api/games/nope").status_code == 404


def test_frontend_is_served():
    r = client.get("/")
    assert r.status_code == 200 and "Ô Ăn Quan" in r.text


def test_tutorial_scenarios_show_each_rule():
    steps = {s["id"]: s for s in client.get("/api/tutorial").json()}
    kinds = lambda k: [e["type"] for e in steps[k]["events"]]
    assert steps["board"]["events"] == []
    assert kinds("sow")[-1] == "stop" and steps["sow"]["events"][-1]["reason"] == "quan"
    assert kinds("continue").count("pickup") == 2
    assert kinds("capture").count("capture") == 2
    assert any(e["type"] == "capture" and e["ingot"] for e in steps["quan"]["events"])
    assert steps["stop"]["events"][-1]["reason"] == "two_empty"
    assert "reseed" in kinds("reseed") and steps["reseed"]["actor"] == "bot"


def test_alpha_beta_gives_the_same_values_as_plain_minimax():
    # Pruning only skips branches that cannot change the answer.
    rng = random.Random(5)
    for _ in range(8):
        s = GameState.initial(first=rng.randint(0, 1))
        for _ in range(rng.randint(0, 6)):
            if s.over:
                break
            s = apply_move(s, rng.choice(s.legal_moves())).state
        if s.over:
            continue
        pruned = MinimaxBot(3, prune=True)
        plain = MinimaxBot(3, prune=False)
        a = pruned.choose(s, random.Random(0)).options
        b = plain.choose(s, random.Random(0)).options
        assert a == b
        assert pruned.nodes <= plain.nodes

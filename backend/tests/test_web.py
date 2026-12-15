"""The serverless API (``oanquan.web``, used on GitHub Pages) must answer like the HTTP one."""

import json

from fastapi.testclient import TestClient

from oanquan.api import app
from oanquan.web import handle


def call(method, path, body=None):
    return json.loads(handle(method, path, json.dumps(body) if body is not None else ""))


def test_health_levels_tutorial_match_http():
    client = TestClient(app)
    for path in ("/health", "/levels", "/tutorial"):
        out = call("GET", path)
        assert out["status"] == 200
        assert out["data"] == client.get("/api" + path).json()


def test_full_turn_cycle():
    game = call("POST", "/games", {"level": 3, "human_first": True, "seed": 1})
    assert game["status"] == 201
    gid = game["data"]["id"]
    move = game["data"]["legal_moves"][0]
    turn = call("POST", f"/games/{gid}/moves", {"pit": int(move[1]), "direction": move[0]})
    assert turn["status"] == 200 and turn["data"]["actor"] == "you"
    if not turn["data"]["game"]["over"]:
        bot = call("POST", f"/games/{gid}/bot-move")
        assert bot["status"] == 200 and bot["data"]["reasoning"]["chosen"] == bot["data"]["move"]
    assert call("GET", f"/games/{gid}")["status"] == 200
    assert call("DELETE", f"/games/{gid}")["status"] == 204
    assert call("GET", f"/games/{gid}")["status"] == 404


def test_errors():
    assert call("POST", "/games", {"level": 9})["status"] == 422
    gid = call("POST", "/games", {"level": 1, "human_first": False})["data"]["id"]
    assert call("POST", f"/games/{gid}/moves", {"pit": 1, "direction": "L"})["status"] == 409
    assert call("POST", f"/games/{gid}/moves", {"pit": 7, "direction": "L"})["status"] == 422
    assert call("GET", "/nope")["status"] == 404
    assert json.loads(handle("POST", "/games", "{bad"))["status"] == 400

import random

import pytest

from oanquan.engine import (
    ALL_MOVES, BOT, DRAW, HUMAN, Direction, GameState, IllegalMoveError, Move, apply_move,
    pit_index,
)


def make(stones, ingots=(True, True), scores=(0, 0), to_move=HUMAN, target=40):
    return GameState(tuple(stones), tuple(ingots), tuple(scores), to_move, target)


def total_points(s: GameState) -> int:
    return sum(s.stones) + 10 * sum(s.ingots) + sum(s.scores)


def test_initial_layout():
    s = GameState.initial()
    assert s.stones == (0, 5, 5, 5, 5, 5, 0, 5, 5, 5, 5, 5)
    assert s.ingots == (True, True)
    assert len(s.legal_moves()) == 10
    assert [m.label for m in ALL_MOVES][:2] == ["L1", "L2"]


def test_pit_mapping_and_directions():
    assert pit_index(HUMAN, 1) == 1 and pit_index(HUMAN, 5) == 5
    assert pit_index(BOT, 1) == 7 and pit_index(BOT, 5) == 11
    assert Direction.L.step == -1 and Direction.R.step == 1
    with pytest.raises(IllegalMoveError):
        pit_index(HUMAN, 6)


def test_simple_sow_then_stop():
    #       idx: 0  1  2  3  4  5  6  7  8  9 10 11
    s = make([0, 0, 2, 0, 0, 0, 0, 3, 0, 0, 0, 0], ingots=(True, False))
    # Human R2: pick 2 from idx2 -> drop 3,4. Next (5) empty, (6) empty -> stop.
    r = apply_move(s, Move(2, Direction.R))
    assert r.state.stones[3:5] == (1, 1)
    assert r.gained == 0
    assert r.events[-1]["type"] == "stop" and r.events[-1]["reason"] == "two_empty"


def test_capture_chain():
    # R1 from idx1 (1 stone): drop on 2. idx3 empty, idx4 has 4 -> eat.
    # idx5 empty, idx6 (quan) has ingot -> eat again (10 + 2 small).
    s = make([0, 1, 0, 0, 4, 0, 2, 9, 0, 0, 0, 0])
    r = apply_move(s, Move(1, Direction.R))
    caps = [e for e in r.events if e["type"] == "capture"]
    assert [c["pos"] for c in caps] == [4, 6]
    assert caps[1]["ingot"] is True and caps[1]["points"] == 12
    assert r.gained == 16
    assert r.state.ingots == (True, False)


def test_continue_sowing_from_next_pit():
    # R1: 1 stone -> idx2. idx3 has 2 -> pick up, sow idx4, idx5. Next idx6 is a
    # non-empty quan -> stop.
    s = make([0, 1, 0, 2, 0, 0, 0, 1, 0, 0, 0, 0])
    r = apply_move(s, Move(1, Direction.R))
    assert [e["type"] for e in r.events][:5] == ["pickup", "drop", "pickup", "drop", "drop"]
    assert r.events[-1]["reason"] == "quan"
    assert r.state.stones[:6] == (0, 0, 1, 0, 1, 1)


def test_clockwise_wraps_around_board():
    # Human L1 from idx1 with 2 stones: drop idx0 (quan), idx11.
    s = make([0, 2, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0], ingots=(True, True))
    r = apply_move(s, Move(1, Direction.L))
    assert [e["pos"] for e in r.events if e["type"] == "drop"] == [0, 11]


def test_cannot_start_from_empty_or_after_game_over():
    s = make([0, 0, 5, 5, 5, 5, 0, 5, 5, 5, 5, 5])
    with pytest.raises(IllegalMoveError):
        apply_move(s, Move(1, Direction.R))
    over = GameState(s.stones, s.ingots, (0, 0), HUMAN, over=True, winner=DRAW)
    assert over.legal_moves() == []


def test_reaching_target_wins():
    s = make([0, 1, 0, 0, 4, 0, 0, 3, 0, 0, 0, 0], ingots=(False, False), scores=(37, 0))
    r = apply_move(s, Move(1, Direction.R))
    assert r.state.over and r.state.winner == HUMAN and r.state.end_reason == "target"


def test_reseed_when_row_empty():
    # Bot's row will be empty after this human move; bot has 7 points -> reseeds.
    s = make([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], ingots=(True, True), scores=(0, 7))
    r = apply_move(s, Move(1, Direction.R))
    assert r.reseed == {"type": "reseed", "player": BOT, "cost": 5}
    assert r.state.scores[BOT] == 2
    assert r.state.stones[7:12] == (1, 1, 1, 1, 1)
    assert r.state.to_move == BOT


def test_game_ends_when_cannot_reseed():
    s = make([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], scores=(4, 3))
    r = apply_move(s, Move(1, Direction.R))
    assert r.state.over and r.state.end_reason == "no_stones"
    assert r.state.scores == (5, 3)  # human swept their 1 stone
    assert r.state.winner == HUMAN


def test_points_are_conserved_in_random_games():
    rng = random.Random(0)
    for _ in range(200):
        s = GameState.initial(first=rng.randint(0, 1))
        start = total_points(s)
        while not s.over:
            s = apply_move(s, rng.choice(s.legal_moves())).state
            assert total_points(s) == start  # reseeds move points score -> board
            assert all(x >= 0 for x in s.stones)


def test_move_parse_roundtrip():
    for m in ALL_MOVES:
        assert Move.parse(m.label) == m
    with pytest.raises(IllegalMoveError):
        Move.parse("X9")


def test_game_ends_when_both_quans_empty():
    s = make([0, 0, 2, 0, 0, 0, 0, 3, 0, 0, 0, 0], ingots=(False, False))
    r = apply_move(s, Move(2, Direction.R))
    assert r.state.over and r.state.end_reason == "quans_captured"
    assert r.state.scores == (2, 3) and r.state.winner == BOT


def test_empty_quan_ends_the_turn():
    # Human R4 from idx4 (1 stone) -> drop on idx5. Next is the right Quan,
    # which is EMPTY (no ingot, no stones). Traditional rule: the turn ends,
    # so the 3 stones at idx7 are NOT captured across the empty Quan.
    s = make([0, 0, 0, 0, 1, 0, 0, 3, 0, 0, 0, 0], ingots=(True, False))
    r = apply_move(s, Move(4, Direction.R))
    assert r.gained == 0
    assert r.events[-1] == {"type": "stop", "reason": "quan", "pos": 6}


def test_quan_is_never_the_gap_in_a_capture_chain():
    # R2: 1 stone -> idx3; idx4 empty, idx5 has 2 -> capture. The next "gap"
    # would be the right Quan (idx6, empty), and idx7 holds 4 stones. The chain
    # must NOT continue across the Quan, so idx7 is safe.
    s = make([0, 0, 1, 0, 0, 2, 0, 4, 0, 0, 0, 0], ingots=(True, False))
    r = apply_move(s, Move(2, Direction.R))
    assert [e["pos"] for e in r.events if e["type"] == "capture"] == [5]
    assert r.state.stones[7] == 4

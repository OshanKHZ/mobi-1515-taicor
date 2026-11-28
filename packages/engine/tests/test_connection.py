import json

import pytest

from engine.connection import CASES, build, serves_after, wait_vs_transfer
from engine.data import DATA

pytestmark = pytest.mark.skipif(not (DATA / "historico").exists(), reason="run scripts/fetch_data.py")
NORTE, GOMIDE = "5149O00193C9", "5149O00083C0"


def test_case_matches_the_readme_story():
    case = build()
    assert case["missed_by_seconds"] == 85  # 898 passed 1min25s after the 809
    assert case["wait_for_next_seconds"] == 1096  # next 809 18min16s later
    assert case["alternative"]["gtfs_confirms"] and case["alternative"]["action"].startswith("Continuar na 898")
    assert case["simulation"]["gain_seconds_per_transfer"] == 1001  # 16min41s
    assert case["simulation"]["break_even_riders_per_transfer"] == 5.6
    assert json.loads((CASES / "caso-898-809-santa-cruz.json").read_text(encoding="utf-8")) == case


def test_gtfs_898_serves_antonio_gomide_after_santa_cruz():
    assert serves_after("f4a56dcd-12b5-4aff-a189-b76f7c59694e", NORTE, GOMIDE)


def test_short_hold_does_not_make_the_transfer():
    case = build()
    short = wait_vs_transfer(case, 1)
    assert not short["transfer_ok"] and short["gain_seconds_per_transfer"] == 0
    assert wait_vs_transfer(case, 5)["gain_seconds_per_transfer"] == 1001 - 120

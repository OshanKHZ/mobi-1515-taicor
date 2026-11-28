import csv

import pytest

from engine.data import DATA
from engine.predict import COLUMNS, Profiles, predict, read_requests, segment_medians, load_all_gps, score, write

pytestmark = pytest.mark.skipif(not (DATA / "exemplos").exists(), reason="run scripts/fetch_data.py")


def test_example_score_and_schema(tmp_path):
    base = DATA / "exemplos/linha-867"
    requests = read_requests(base / "pedidos-de-previsao.csv")
    predictions, _ = predict(load_all_gps([base / "gps.jsonl.gz"]), requests, Profiles(segment_medians(("07", "14"))))
    path = tmp_path / "previsoes.csv"
    write(path, requests, predictions)
    with open(path, encoding="utf-8") as f:
        rows = list(csv.reader(f))
    assert rows[0] == COLUMNS and len(rows) == len(requests) + 1
    # Never predict an arrival before the request was made.
    assert all(r[3] >= r[0] for r in rows[1:] if r[3])
    assert score(path, base / "pedidos-de-previsao.csv", base / "chegadas-observadas.csv")["nota"] > 80

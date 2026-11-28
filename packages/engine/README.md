# engine

Preparação dos dados, previsão, detecção, simulação e CSVs da banca. Python 3.11+.

```sh
python3 -m venv .venv && .venv/bin/pip install -r packages/engine/requirements.txt   # na raiz
.venv/bin/python scripts/fetch_data.py
.venv/bin/python -m pytest packages/engine
```

Os dados vêm de `.references/builders-day-rio/mobilidade` (ver [docs/data-inventory.md](../../docs/data-inventory.md)).
O parser oficial `scripts/chegadas_observadas.py` é reusado via `engine.data.reference()` para que as passagens batam com as dos jurados.

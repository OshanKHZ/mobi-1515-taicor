"""Download the official Builders Day mobility data into .references/ (gitignored).

Sparse-clones only `mobilidade/` from jucmaluco/builders-day-rio at a pinned commit,
then checks that every file the engine reads is present. The engine executes the
official `scripts/chegadas_observadas.py`, so bump PINNED only after reviewing the diff.
"""
import subprocess
import sys
from pathlib import Path

REPO = "https://github.com/jucmaluco/builders-day-rio.git"
PINNED = "139182afbfeaef3d177d5683d6d19c7adf4ab48d"
ROOT = Path(__file__).resolve().parents[1]
CLONE = ROOT / ".references/builders-day-rio"
DATA = CLONE / "mobilidade"

REQUIRED = [
    "caso-adicional/gps.jsonl.gz",
    "caso-adicional/pedidos-de-previsao.csv",
    "caso-principal/gps-sabado-a.jsonl.xz",
    "caso-principal/gps-sabado-b.jsonl.xz",
    "caso-principal/pedidos-de-previsao.csv",
    "historico/chegadas-observadas-2026-11-21.csv.gz",
    "referencias/gtfs_schedule.zip",
    "referencias/modelo-previsoes.csv",
    "scripts/chegadas_observadas.py",
    "scripts/avaliar_previsao.py",
    "scripts/baseline_previsao.py",
]


def git(*args: str, cwd: Path | None = None) -> None:
    subprocess.run(["git", *args], cwd=cwd, check=True)


def main() -> int:
    if not (CLONE / ".git").exists():
        CLONE.parent.mkdir(parents=True, exist_ok=True)
        git("clone", "--no-checkout", "--filter=blob:none", "--sparse", REPO, str(CLONE))
        git("sparse-checkout", "set", "mobilidade", cwd=CLONE)
    git("fetch", "--quiet", "origin", PINNED, cwd=CLONE)
    git("checkout", "--quiet", "--detach", PINNED, cwd=CLONE)
    missing = [name for name in REQUIRED if not (DATA / name).is_file()]
    if missing:
        print("Missing files:", *missing, sep="\n  ", file=sys.stderr)
        return 1
    print(f"OK: {len(REQUIRED)} required files in {DATA.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

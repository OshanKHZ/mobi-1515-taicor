"""Download the official Builders Day mobility data into .references/ (gitignored).

Sparse-clones only `mobilidade/` from jucmaluco/builders-day-rio, then checks that
every file the engine reads is present. Re-running updates the clone.
"""
import subprocess
import sys
from pathlib import Path

REPO = "https://github.com/jucmaluco/builders-day-rio.git"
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
    if (CLONE / ".git").exists():
        git("pull", "--ff-only", cwd=CLONE)
    else:
        CLONE.parent.mkdir(parents=True, exist_ok=True)
        git("clone", "--depth", "1", "--filter=blob:none", "--sparse", REPO, str(CLONE))
        git("sparse-checkout", "set", "mobilidade", cwd=CLONE)
    missing = [name for name in REQUIRED if not (DATA / name).is_file()]
    if missing:
        print("Missing files:", *missing, sep="\n  ", file=sys.stderr)
        return 1
    print(f"OK: {len(REQUIRED)} required files in {DATA.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

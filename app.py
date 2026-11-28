import sys
from pathlib import Path

# The API uses the same module root as Uvicorn's --app-dir.
sys.path.insert(0, str(Path(__file__).resolve().parent / "packages" / "server"))

from packages.server.main import app

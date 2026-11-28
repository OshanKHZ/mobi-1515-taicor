set windows-shell := ["cmd.exe", "/D", "/C"]

python := env_var_or_default("PYTHON", if os() == "windows" { "python" } else { "python3" })
venv_python := if os() == "windows" { '.venv\Scripts\python.exe' } else { ".venv/bin/python" }
mod db 'db.just'
default:
    @just --list --list-submodules

# Prepare the local Python environment and credentials
setup:
    "{{python}}" scripts/setup_env.py
    {{if path_exists(venv_python) == "true" { "echo Using existing .venv" } else { '"' + python + '"' + " -m venv .venv" } }}
    "{{venv_python}}" -m pip install -r packages/server/requirements.txt -r packages/engine/requirements.txt

# Start the API with automatic reload
dev:
    "{{venv_python}}" -m uvicorn main:app --app-dir packages/server --env-file .env --port 8765 --reload

# Download the official Builders Day data into .references/
data:
    "{{venv_python}}" scripts/fetch_data.py

# Recompute the materialized demo cases served by the API
cases:
    cd packages/engine && "../../{{venv_python}}" -m engine.detect_headway && "../../{{venv_python}}" -m engine.connection && "../../{{venv_python}}" -m engine.arrivals

# Check the running API against the numbers in the demo rehearsal checklist
rehearse base="http://127.0.0.1:8765":
    "{{venv_python}}" scripts/rehearse.py {{base}}

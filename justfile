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
    "{{venv_python}}" -m pip install -r packages/server/requirements.lock

# Start the API with automatic reload
dev:
    "{{venv_python}}" -m uvicorn main:app --app-dir packages/server --env-file .env --port 8765 --reload

demo-setup:
    {{venv_python}} -m pip install -r tools/replay/requirements.lock

# Load an optional demo scenario
replay scenario="scenarios/builders-day-rio/malafaia.json":
    {{venv_python}} -m tools.replay "{{scenario}}"

# Export both challenge prediction files
forecasts:
    {{venv_python}} -m tools.forecasts

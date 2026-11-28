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

# Reconstruct the 371 signal and import it into the review queue
replay:
    "{{venv_python}}" packages/server/storage/import_signal.py --replay

# Export both challenge prediction files
forecasts:
    {{venv_python}} -m tools.forecasts

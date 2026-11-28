set windows-shell := ["cmd.exe", "/D", "/C"]

venv_python := if os() == "windows" { '.venv\Scripts\python.exe' } else { ".venv/bin/python" }
compose := "docker compose --env-file .env -f infra/compose.yaml"

# Start PostgreSQL and wait until it accepts connections
up:
    {{compose}} up -d --wait

# Stop PostgreSQL and keep its data volume
down:
    {{compose}} down

logs:
    {{compose}} logs -f db

# Apply pending migrations
migrate:
    "{{venv_python}}" packages/server/storage/init_db.py

# Recreate local application tables
[confirm("Reset local alerts and review decisions?")]
reset:
    "{{venv_python}}" packages/server/storage/init_db.py --reset-local

# Apply migrations and load idempotent development data
seed:
    "{{venv_python}}" packages/server/storage/init_db.py --seed-dev

# Apply migrations and load the development case into a dedicated preview database
prepare-preview:
    "{{venv_python}}" packages/server/storage/init_db.py --prompt-dsn --seed-dev

# Verify the data dictionary against PostgreSQL
check:
    "{{venv_python}}" packages/server/storage/check_dictionary.py

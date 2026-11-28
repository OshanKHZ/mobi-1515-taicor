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

# Apply pending migrations and load the replay seed
migrate:
    "{{venv_python}}" packages/server/storage/init_db.py

# Recreate local application tables and restore the replay seed
[confirm("Reset local alerts and review decisions?")]
reset:
    "{{venv_python}}" packages/server/storage/init_db.py --reset-local

# Set the demo reviewer password after migrations
demo-user:
    "{{venv_python}}" packages/server/storage/provision_demo.py

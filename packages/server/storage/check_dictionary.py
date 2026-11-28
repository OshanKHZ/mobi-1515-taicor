import os
from pathlib import Path

import psycopg
import yaml
from dotenv import load_dotenv
from pydantic import BaseModel, ConfigDict, StringConstraints
from typing import Annotated


Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class Column(BaseModel):
    model_config = ConfigDict(extra="forbid")
    description: Text


class Table(Column):
    grain: Text
    columns: dict[str, Column]


class Dictionary(BaseModel):
    model_config = ConfigDict(extra="forbid")
    tables: dict[str, Table]


def check(database_url: str, path: Path):
    catalog = Dictionary.model_validate(yaml.safe_load(path.read_text(encoding="utf-8")))
    documented = {(name, column) for name, table in catalog.tables.items() for column in table.columns}
    with psycopg.connect(database_url) as db:
        rows = db.execute("""
            SELECT t.table_schema || '.' || t.table_name, c.column_name
            FROM information_schema.tables AS t
            JOIN information_schema.columns AS c USING (table_schema, table_name)
            WHERE t.table_schema IN ('public', 'access') AND t.table_type = 'BASE TABLE'
        """).fetchall()
    actual = set(rows)
    issues = []
    for label, names in [
        ("Undocumented columns", actual - documented),
        ("Unknown columns", documented - actual),
    ]:
        if names:
            issues.append(f"{label}: " + ", ".join(f"{table}.{column}" for table, column in sorted(names)))
    if not actual or set(catalog.tables) != {table for table, _ in actual}:
        issues.append("Dictionary tables must match the migrated application schemas")
    if issues:
        raise SystemExit("\n".join(issues))
    print(f"Validated {len(catalog.tables)} tables and {len(actual)} columns")


if __name__ == "__main__":
    storage = Path(__file__).resolve().parent
    load_dotenv(storage.parents[2] / ".env")
    check(os.environ["DATABASE_URL"], storage / "dictionary.yaml")

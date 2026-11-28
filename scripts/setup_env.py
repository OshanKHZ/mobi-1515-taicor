import os
import secrets
from pathlib import Path


def create_env(path: Path) -> None:
    password = secrets.token_hex(24)
    content = (
        f"POSTGRES_PASSWORD={password}\n"
        f"DATABASE_URL=postgresql://mobility:{password}@127.0.0.1:55432/mobility\n"
        "DEMO_LOGIN_ENABLED=true\n"
        f"REVIEW_TOKEN={secrets.token_hex(32)}\n"
    )
    try:
        fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError:
        return
    with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as file:
        file.write(content)


if __name__ == "__main__":
    create_env(Path(__file__).resolve().parents[1] / ".env")

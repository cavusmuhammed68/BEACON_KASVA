"""Expressions of interest from industry, stored in a local SQLite file.

The database lives in instance/ (never committed). Export it to CSV with
`python manage.py export-interest`.
"""
from __future__ import annotations

import csv
import io
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

FIELDS = ("created", "name", "organisation", "role", "email", "sector", "interests", "message")

SCHEMA = """
CREATE TABLE IF NOT EXISTS interest (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created TEXT NOT NULL,
    name TEXT NOT NULL,
    organisation TEXT NOT NULL,
    role TEXT,
    email TEXT NOT NULL,
    sector TEXT,
    interests TEXT,
    message TEXT
);
"""


class InterestStore:
    """Tiny repository around one SQLite table."""

    def __init__(self, path: Path | str):
        self.path = Path(path)

    def _connect(self) -> sqlite3.Connection:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(self.path)
        conn.row_factory = sqlite3.Row
        return conn

    def init(self) -> None:
        with closing(self._connect()) as conn, conn:
            conn.executescript(SCHEMA)

    def add(self, record: dict) -> int:
        row = {key: record.get(key, "") for key in FIELDS}
        row["created"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with closing(self._connect()) as conn, conn:
            cursor = conn.execute(
                f"INSERT INTO interest ({', '.join(FIELDS)}) VALUES ({', '.join('?' for _ in FIELDS)})",
                tuple(row[key] for key in FIELDS),
            )
            return int(cursor.lastrowid)

    def all(self) -> list[dict]:
        with closing(self._connect()) as conn:
            rows = conn.execute(f"SELECT id, {', '.join(FIELDS)} FROM interest ORDER BY id").fetchall()
        return [dict(r) for r in rows]

    def count(self) -> int:
        with closing(self._connect()) as conn:
            return int(conn.execute("SELECT COUNT(*) FROM interest").fetchone()[0])

    def export_csv(self) -> str:
        buffer = io.StringIO()
        writer = csv.DictWriter(buffer, fieldnames=("id",) + FIELDS)
        writer.writeheader()
        for row in self.all():
            writer.writerow(row)
        return buffer.getvalue()

"""SQLite access.

The database is deliberately disposable: it is deleted and recreated from the
schema below on every startup, so there are no migrations to maintain while the
product is still taking shape.
"""

import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

SCHEMA = """
CREATE TABLE users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
"""


@contextmanager
def connection(path: Path) -> Iterator[sqlite3.Connection]:
    """Opens a connection, commits on success, rolls back on error, always closes.

    `sqlite3.Connection` is itself a context manager, but it only manages the
    transaction — it leaves the file open. That lingering handle keeps a lock on
    Windows and stops the disposable database from being replaced, so closing is
    handled here rather than left to the garbage collector.
    """
    open_connection = sqlite3.connect(path)
    open_connection.row_factory = sqlite3.Row

    try:
        with open_connection:
            open_connection.execute("PRAGMA foreign_keys = ON")
            yield open_connection
    finally:
        open_connection.close()


def init_db(path: Path) -> None:
    """Drops any existing database file and rebuilds it from `SCHEMA`."""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.unlink(missing_ok=True)

    with connection(path) as open_connection:
        open_connection.executescript(SCHEMA)

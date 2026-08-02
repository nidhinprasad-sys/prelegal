"""The disposable database: schema, and the guarantee that it starts empty."""

import sqlite3
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.database import connection, init_db

INSERT_USER = "INSERT INTO users (email, password_hash) VALUES (?, ?)"
COUNT_USERS = "SELECT COUNT(*) AS total FROM users"


def _user_count(path: Path) -> int:
    with connection(path) as open_connection:
        return open_connection.execute(COUNT_USERS).fetchone()["total"]


def test_init_db_creates_the_users_table(tmp_path: Path) -> None:
    database = tmp_path / "prelegal.db"

    init_db(database)

    with connection(database) as open_connection:
        columns = {row["name"] for row in open_connection.execute("PRAGMA table_info(users)")}

    assert columns == {"id", "email", "password_hash", "created_at"}


def test_init_db_creates_missing_parent_directories(tmp_path: Path) -> None:
    database = tmp_path / "nested" / "data" / "prelegal.db"

    init_db(database)

    assert database.is_file()


def test_init_db_discards_data_from_a_previous_run(tmp_path: Path) -> None:
    database = tmp_path / "prelegal.db"
    init_db(database)
    with connection(database) as open_connection:
        open_connection.execute(INSERT_USER, ("a@example.com", "x"))
    assert _user_count(database) == 1

    init_db(database)

    assert _user_count(database) == 0


def test_email_is_unique(tmp_path: Path) -> None:
    database = tmp_path / "prelegal.db"
    init_db(database)

    with connection(database) as open_connection:
        open_connection.execute(INSERT_USER, ("a@example.com", "x"))
        with pytest.raises(sqlite3.IntegrityError):
            open_connection.execute(INSERT_USER, ("a@example.com", "y"))


def test_startup_builds_the_database(client: TestClient, settings: Settings) -> None:
    """Starting the app is enough to get a usable database — no setup step."""
    assert settings.database_path.is_file()
    assert _user_count(settings.database_path) == 0

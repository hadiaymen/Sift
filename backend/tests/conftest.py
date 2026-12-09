"""Pytest configuration and isolated temporary database fixture."""

import os
from pathlib import Path
import sys

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import get_settings
from app.database.connection import init_db
from app.main import create_app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch):
    db_file = tmp_path / "test_sift.db"
    monkeypatch.setenv("SIFT_DATABASE_URL", f"sqlite:///{db_file.as_posix()}")
    monkeypatch.setenv("SIFT_LLM_PROVIDER", "none")
    get_settings.cache_clear()
    init_db(db_file)
    app = create_app()
    with TestClient(app) as tc:
        yield tc
    get_settings.cache_clear()

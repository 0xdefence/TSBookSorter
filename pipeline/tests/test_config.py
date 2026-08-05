import pytest

from kb.config import get_settings


def test_settings_read_database_url_from_env(monkeypatch):
    monkeypatch.setenv("KB_DATABASE_URL", "postgresql://u:p@localhost:5432/db")
    get_settings.cache_clear()

    settings = get_settings()

    assert settings.database_url == "postgresql://u:p@localhost:5432/db"


def test_settings_have_chunking_defaults(monkeypatch):
    monkeypatch.setenv("KB_DATABASE_URL", "postgresql://u:p@localhost:5432/db")
    get_settings.cache_clear()

    settings = get_settings()

    assert settings.target_chunk_tokens == 800
    assert settings.chunk_overlap_tokens == 80
    assert settings.parser_version == "1"


def test_settings_are_cached(monkeypatch):
    monkeypatch.setenv("KB_DATABASE_URL", "postgresql://u:p@localhost:5432/db")
    get_settings.cache_clear()

    assert get_settings() is get_settings()

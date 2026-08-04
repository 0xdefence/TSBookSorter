"""Runtime configuration, read from KB_-prefixed environment variables."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="KB_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str

    # Segmentation
    target_chunk_tokens: int = 800
    chunk_overlap_tokens: int = 80

    # Parsing
    min_chars_per_page: int = 50
    parser_version: str = "1"


@lru_cache
def get_settings() -> Settings:
    """Return cached settings. Call get_settings.cache_clear() in tests."""
    return Settings()

"""Application configuration for TrustBench AI."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "TrustBench AI"
    app_version: str = "1.0.0"
    database_url: str = "sqlite:///./trustbench.db"
    cors_origins: list[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    default_confidence_level: float = 0.95

    model_config = SettingsConfigDict(env_prefix="TRUSTBENCH_")


settings = Settings()

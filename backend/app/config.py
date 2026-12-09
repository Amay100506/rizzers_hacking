from functools import lru_cache
from typing import Literal
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "ScopeForge AI"
    app_version: str = "1.0.0"
    environment: Literal["development", "production", "test"] = "development"
    cors_origins: str = (
        "http://localhost:3000,http://127.0.0.1:3000,"
        "https://rizzers-hacking.netlify.app,https://amay100506.github.io"
    )

    # Database: PostgreSQL in production/Docker, local SQLite fallback for instant zero-config startup
    database_url: str = "sqlite:///./scopeforge.db"

    # AI Inference Configuration (Open-source first)
    # Supported: "auto" (try Ollama -> OpenAI-compat -> Deterministic), "ollama", "openai_compat", "deterministic"
    ai_provider: Literal["auto", "ollama", "openai_compat", "deterministic"] = "auto"

    # Ollama (local open-weight models like Qwen3 / Qwen2.5 / Llama 3.1)
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "qwen2.5:3b"

    # Any OpenAI-compatible open-source inference endpoint (vLLM, Groq, Together, OpenRouter, HF Inference)
    openai_compat_base_url: str = ""
    openai_compat_api_key: str = ""
    openai_compat_model: str = "Qwen/Qwen2.5-72B-Instruct"

    llm_timeout_seconds: float = 120.0
    max_request_chars: int = 25000

    @property
    def normalized_database_url(self) -> str:
        """Normalize postgres:// or postgresql:// (e.g., from Supabase/Render) to postgresql+psycopg://."""
        url = self.database_url.strip()
        if url.startswith("postgres://"):
            url = "postgresql+psycopg://" + url[len("postgres://") :]
        elif url.startswith("postgresql://"):
            url = "postgresql+psycopg://" + url[len("postgresql://") :]
        return url

    @property
    def cors_origin_list(self) -> list[str]:
        if self.cors_origins.strip() == "*":
            return ["*"]
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()

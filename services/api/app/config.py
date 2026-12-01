"""Settings, read from the repo-root .env (shared with the web app)."""

from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_ENV = Path(__file__).resolve().parents[3] / ".env"

# Export .env into os.environ too: the Langfuse SDK reads its keys from there.
load_dotenv(ROOT_ENV, override=False)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT_ENV, extra="ignore")

    # Groq (OpenAI-compatible API). GROQ_API_KEY preferred; API_KEY accepted for older .env files.
    groq_api_key: str = Field(validation_alias=AliasChoices("GROQ_API_KEY", "API_KEY"))
    llm_base_url: str = "https://api.groq.com/openai/v1"
    # Writes the note: needs reasoning over code-switched Urdu/English.
    draft_model: str = "openai/gpt-oss-120b"
    # Fast checks and LLM-as-judge.
    judge_model: str = "openai/gpt-oss-20b"
    # gpt-oss reasoning budget: "low" | "medium" | "high". Lower = fewer tokens, faster.
    draft_reasoning_effort: str = "low"  # evals: same accuracy as medium, ~40% faster

    database_url: str = Field(validation_alias=AliasChoices("DATABASE_URL"))

    langfuse_public_key: str | None = None
    langfuse_secret_key: str | None = None

    # Browser origins allowed to call the API (the Next.js app in dev).
    cors_origins: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]
    # Also allow any local port and phones on the local network during development.
    cors_origin_regex: str = (
        r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$"
    )

    @property
    def async_database_url(self) -> str:
        """SQLAlchemy async URL (asyncpg driver)."""
        url = self.database_url
        for prefix in ("postgresql://", "postgres://"):
            if url.startswith(prefix):
                return "postgresql+asyncpg://" + url[len(prefix) :]
        return url

    @property
    def tracing_enabled(self) -> bool:
        return bool(self.langfuse_public_key and self.langfuse_secret_key)


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]

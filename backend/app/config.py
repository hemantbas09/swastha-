from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Local default is SQLite so the app runs with zero setup.
    # For production, point this at Supabase / Postgres (PostGIS), e.g.:
    #   postgresql+psycopg://user:pass@host:5432/dbname
    database_url: str = "sqlite:///./swastha.db"

    # CORS origins for the React frontend.
    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:3000"]

    # Groq powers the natural-language hospital search ("AI" intent parsing).
    # Get a free key at https://console.groq.com (no credit card).
    # If unset, the app falls back to a local keyword matcher.
    groq_api_key: str | None = None
    groq_model: str = "llama-3.3-70b-versatile"


settings = Settings()

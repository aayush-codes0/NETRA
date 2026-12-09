from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    netra_secret_key: str = "dev-only-change-me"
    netra_database_url: str = "sqlite:///./netra.db"
    netra_cors_origins: str = "http://localhost:5173"
    groq_api_key: str = ""
    groq_model: str = "llama-3.1-8b-instant"
    netra_access_token_minutes: int = 480

    @property
    def secret_key(self) -> str:
        return self.netra_secret_key

    @property
    def database_url(self) -> str:
        return self.netra_database_url

    @property
    def access_token_minutes(self) -> int:
        return self.netra_access_token_minutes

    @property
    def cors_origin_list(self) -> list[str]:
        return [item.strip() for item in self.netra_cors_origins.split(",") if item.strip()]


settings = Settings()

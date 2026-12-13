
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str
    secret_key: str  # Required; never hardcode.

    access_token_minutes: int = 60
    cors_origins: str = "http://localhost:5173"

    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"

    # Existing data.gov.in integration
    data_gov_api_key: str = ""
    market_resource_id: str = ""

    # CEDA Agmarknet integration
    ceda_api_key: str = ""
    ceda_base_url: str = "https://api.ceda.ashoka.edu.in/v1"

    iot_device_token: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore",
    )


settings = Settings()

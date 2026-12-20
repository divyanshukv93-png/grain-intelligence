from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str
    secret_key: str

    access_token_minutes: int = 60
    cors_origins: str = "http://localhost:5173"

    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.8-flash"

    data_gov_api_key: str = ""
    market_resource_id: str = ""

    ceda_api_key: str = ""
    ceda_base_url: str = "https://api.ceda.ashoka.edu.in/v1"

    iot_device_token: str = ""

    # Cloudflare environmental-data proxy
    weather_proxy_url: str = (
        "https://grain-intelligence-frontend.divyanshukv93.workers.dev"
    )
    weather_proxy_secret: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore",
    )


settings = Settings()
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api import (
    about,
    assistant,
    auth,
    ceda,
    certificates,
    chat,
    disease,
    environment,
    iot,
    market_data,
    marketplace,
    orders,
    reports,
    storage,
)
from app.core.config import settings
from app.database.session import engine
from app.models import models  # noqa: F401

app = FastAPI(title="Grain Intelligence API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in settings.cors_origins.split(",")
        if origin.strip()
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)

routers = (
    auth.router,
    marketplace.router,
    environment.router,
    chat.router,
    disease.router,
    market_data.router,
    orders.router,
    certificates.router,
    iot.router,
    storage.router,
    assistant.router,
    about.router,
    ceda.router,
    reports.router,
)

for router in routers:
    app.include_router(router)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": "grain-intelligence-api",
    }


@app.get("/api/ready")
def readiness():
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))

        return {
            "status": "ready",
            "database": "connected",
        }
    except Exception:
        raise HTTPException(503, "Database unavailable")
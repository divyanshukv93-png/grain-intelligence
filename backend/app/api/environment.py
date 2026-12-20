from datetime import datetime
import httpx

from fastapi import APIRouter, Depends, HTTPException, Query
from app.api.deps import current_user
from app.models.models import User

router = APIRouter(prefix="/api/environment", tags=["environment"])

WEATHER_URL = "https://api.open-meteo.com/v1/forecast"
AIR_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"


async def fetch_json(url: str, params: dict):
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.get(url, params=params)
            response.raise_for_status()
            return response.json()
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Environmental data provider returned HTTP {exc.response.status_code}.",
        )
    except (httpx.RequestError, ValueError):
        raise HTTPException(
            status_code=502,
            detail="Could not retrieve environmental data from the provider.",
        )


def validate_coordinates(latitude: float, longitude: float):
    if not -90 <= latitude <= 90 or not -180 <= longitude <= 180:
        raise HTTPException(status_code=422, detail="Invalid coordinates.")


@router.get("/weather")
async def weather(
    latitude: float = Query(28.6692, ge=-90, le=90),
    longitude: float = Query(77.4538, ge=-180, le=180),
    _: User = Depends(current_user),
):
    validate_coordinates(latitude, longitude)

    params = {
        "latitude": latitude,
        "longitude": longitude,
        "current": (
            "temperature_2m,relative_humidity_2m,apparent_temperature,"
            "precipitation,rain,wind_speed_10m,surface_pressure"
        ),
        "hourly": (
            "temperature_2m,relative_humidity_2m,precipitation,"
            "wind_speed_10m"
        ),
        "past_days": 1,
        "forecast_days": 1,
        "timezone": "auto",
    }

    data = await fetch_json(WEATHER_URL, params)
    current = data.get("current") or {}
    hourly = data.get("hourly") or {}

    times = hourly.get("time", [])
    temperatures = hourly.get("temperature_2m", [])
    humidities = hourly.get("relative_humidity_2m", [])
    precipitation = hourly.get("precipitation", [])
    winds = hourly.get("wind_speed_10m", [])

    now = datetime.now().astimezone().replace(tzinfo=None)
    valid_indices = []

    for index, timestamp in enumerate(times):
        try:
            point_time = datetime.fromisoformat(timestamp)
            if point_time <= now:
                valid_indices.append(index)
        except (ValueError, TypeError):
            continue

    valid_indices = valid_indices[-24:]

    history = []
    for index in valid_indices:
        history.append({
            "time": times[index],
            "temperature_c": temperatures[index] if index < len(temperatures) else None,
            "humidity_pct": humidities[index] if index < len(humidities) else None,
            "precipitation_mm": precipitation[index] if index < len(precipitation) else None,
            "wind_speed_kmh": winds[index] if index < len(winds) else None,
        })

    return {
        "source": "Open-Meteo Weather API",
        "data_type": "weather_model",
        "location": {
            "latitude": data.get("latitude"),
            "longitude": data.get("longitude"),
            "timezone": data.get("timezone"),
        },
        "observed_at": current.get("time"),
        "current": {
            "temperature_c": current.get("temperature_2m"),
            "humidity_pct": current.get("relative_humidity_2m"),
            "apparent_temperature_c": current.get("apparent_temperature"),
            "precipitation_mm": current.get("precipitation"),
            "rain_mm": current.get("rain"),
            "wind_speed_kmh": current.get("wind_speed_10m"),
            "surface_pressure_hpa": current.get("surface_pressure"),
        },
        "history": history,
        "fetched_at": datetime.now().astimezone().isoformat(),
    }


@router.get("/air-quality")
async def air_quality(
    latitude: float = Query(28.6692, ge=-90, le=90),
    longitude: float = Query(77.4538, ge=-180, le=180),
    _: User = Depends(current_user),
):
    validate_coordinates(latitude, longitude)

    params = {
        "latitude": latitude,
        "longitude": longitude,
        "current": (
            "pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,"
            "ozone,us_aqi,european_aqi"
        ),
        "timezone": "auto",
    }

    data = await fetch_json(AIR_URL, params)
    current = data.get("current") or {}

    return {
        "source": "Open-Meteo Air Quality API",
        "data_type": "air_quality_model",
        "location": {
            "latitude": data.get("latitude"),
            "longitude": data.get("longitude"),
            "timezone": data.get("timezone"),
        },
        "observed_at": current.get("time"),
        "current": {
            "pm2_5": current.get("pm2_5"),
            "pm10": current.get("pm10"),
            "carbon_monoxide": current.get("carbon_monoxide"),
            "nitrogen_dioxide": current.get("nitrogen_dioxide"),
            "ozone": current.get("ozone"),
            "us_aqi": current.get("us_aqi"),
            "european_aqi": current.get("european_aqi"),
        },
        "fetched_at": datetime.now().astimezone().isoformat(),
    }

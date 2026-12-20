import asyncio
import json
import time
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

import httpx

from fastapi import APIRouter, Depends, HTTPException, Query
from app.api.deps import current_user
from app.models.models import User

router = APIRouter(prefix="/api/environment", tags=["environment"])

WEATHER_URL = "https://api.open-meteo.com/v1/forecast"
AIR_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"

# In-memory cache: key -> (data, fetched_monotonic, fetched_iso)
_CACHE = {}
_CACHE_LOCK = asyncio.Lock()

STALE_LIMIT_SECONDS = 6 * 60 * 60


def utc_now():
    return datetime.now(timezone.utc).isoformat()


def validate_coordinates(latitude: float, longitude: float):
    if not -90 <= latitude <= 90 or not -180 <= longitude <= 180:
        raise HTTPException(status_code=422, detail="Invalid coordinates.")


def cache_key(url: str, params: dict):
    return url + "|" + json.dumps(params, sort_keys=True)


def retry_delay(response, attempt: int):
    header = response.headers.get("Retry-After")

    if header:
        try:
            return min(max(float(header), 0), 4)
        except ValueError:
            try:
                retry_time = parsedate_to_datetime(header)
                seconds = (
                    retry_time - datetime.now(timezone.utc)
                ).total_seconds()
                return min(max(seconds, 0), 4)
            except (TypeError, ValueError, OverflowError):
                pass

    return min(2 ** attempt, 4)


async def fetch_json(url: str, params: dict, ttl_seconds: int):
    key = cache_key(url, params)

    # Serialize provider requests to avoid duplicate concurrent requests.
    async with _CACHE_LOCK:
        now = time.monotonic()
        cached = _CACHE.get(key)

        if cached:
            cached_data, cached_at, cached_iso = cached
            age = now - cached_at

            if age < ttl_seconds:
                result = dict(cached_data)
                result["_cache"] = {
                    "status": "cached",
                    "fetched_at": cached_iso,
                }
                return result

        last_error = None

        for attempt in range(3):
            try:
                async with httpx.AsyncClient(timeout=20) as client:
                    response = await client.get(url, params=params)

                    if response.status_code == 429:
                        last_error = "rate_limit"

                        if attempt < 2:
                            await asyncio.sleep(
                                retry_delay(response, attempt)
                            )
                            continue

                        break

                    response.raise_for_status()
                    data = response.json()

                    if not isinstance(data, dict):
                        raise ValueError("Invalid provider response.")

                    fetched_iso = utc_now()

                    _CACHE[key] = (
                        data,
                        time.monotonic(),
                        fetched_iso,
                    )

                    result = dict(data)
                    result["_cache"] = {
                        "status": "live",
                        "fetched_at": fetched_iso,
                    }
                    return result

            except httpx.HTTPStatusError as exc:
                last_error = f"http_{exc.response.status_code}"
                break

            except (httpx.RequestError, ValueError):
                last_error = "provider_error"
                break

        # Use old real provider data only when it is within the stale limit.
        cached = _CACHE.get(key)

        if cached:
            cached_data, cached_at, cached_iso = cached
            age = time.monotonic() - cached_at

            if age <= STALE_LIMIT_SECONDS:
                result = dict(cached_data)
                result["_cache"] = {
                    "status": "stale",
                    "fetched_at": cached_iso,
                }
                return result

        if last_error == "rate_limit":
            raise HTTPException(
                status_code=503,
                detail=(
                    "Open-Meteo is rate-limiting requests. "
                    "No recent cached data is available. Please try again later."
                ),
                headers={"Retry-After": "60"},
            )

        raise HTTPException(
            status_code=503,
            detail=(
                "Environmental data provider is temporarily unavailable. "
                "No recent cached data is available."
            ),
        )


def response_metadata(data):
    metadata = data.get("_cache") or {}

    return {
        "cache_status": metadata.get("status", "unknown"),
        "fetched_at": metadata.get("fetched_at"),
        "served_at": utc_now(),
    }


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

    data = await fetch_json(WEATHER_URL, params, ttl_seconds=900)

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
        **response_metadata(data),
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

    data = await fetch_json(AIR_URL, params, ttl_seconds=1800)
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
        **response_metadata(data),
    }

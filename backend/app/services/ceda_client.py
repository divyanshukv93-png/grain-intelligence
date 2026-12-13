
from __future__ import annotations

import time
from datetime import date
from typing import Any

import httpx

from app.core.config import settings


class CedaAPIError(Exception):
    pass


class CedaAuthenticationError(CedaAPIError):
    pass


class CedaClient:
    def __init__(self):
        self.base_url = settings.ceda_base_url.rstrip("/")
        self.token = settings.ceda_api_key

        if not self.token:
            raise CedaAuthenticationError(
                "CEDA_API_KEY is missing from backend .env"
            )

        self.timeout = httpx.Timeout(60.0, connect=15.0)

    def _request(
        self,
        method: str,
        endpoint: str,
        *,
        json: dict | None = None,
    ) -> dict[str, Any]:
        url = f"{self.base_url}/{endpoint.lstrip('/')}"
        headers = {
            "Authorization": f"Bearer {self.token}",
            "Accept": "application/json",
            "Content-Type": "application/json",
        }

        last_error = None

        for attempt in range(4):
            try:
                with httpx.Client(
                    timeout=self.timeout,
                    headers=headers,
                ) as client:
                    response = client.request(
                        method,
                        url,
                        json=json,
                    )

                if response.status_code == 401:
                    raise CedaAuthenticationError(
                        "CEDA token expired or is invalid. "
                        "Renew CEDA_API_KEY in .env and restart the backend."
                    )

                if response.status_code == 429 or response.status_code >= 500:
                    last_error = (
                        f"CEDA returned HTTP {response.status_code}: "
                        f"{response.text[:500]}"
                    )
                    if attempt < 3:
                        time.sleep(2 ** attempt)
                        continue

                response.raise_for_status()

                try:
                    payload = response.json()
                except ValueError as exc:
                    raise CedaAPIError(
                        "CEDA returned a non-JSON response."
                    ) from exc

                if not isinstance(payload, dict):
                    raise CedaAPIError("Unexpected CEDA response format.")

                output = payload.get("output")

                if isinstance(output, dict):
                    response_type = str(output.get("type", "")).lower()

                    if response_type == "error":
                        raise CedaAPIError(
                            str(output.get("message", "CEDA API error"))
                        )

                    data = output.get("data", [])
                    if data is None:
                        return {"data": []}
                    if not isinstance(data, list):
                        raise CedaAPIError(
                            "CEDA output.data was not a list."
                        )
                    return {"data": data, "message": output.get("message")}

                # Some documented endpoints may return {"data": [...]}.
                data = payload.get("data")
                if isinstance(data, list):
                    return {"data": data}

                raise CedaAPIError(
                    "CEDA response did not contain output.data or data."
                )

            except CedaAuthenticationError:
                raise
            except httpx.HTTPStatusError as exc:
                raise CedaAPIError(
                    f"CEDA HTTP error {exc.response.status_code}: "
                    f"{exc.response.text[:500]}"
                ) from exc
            except httpx.RequestError as exc:
                last_error = f"CEDA connection error: {exc}"
                if attempt < 3:
                    time.sleep(2 ** attempt)
                    continue

        raise CedaAPIError(last_error or "CEDA request failed.")

    def commodities(self) -> list[dict]:
        return self._request(
            "GET",
            "/agmarknet/commodities",
        )["data"]

    def geographies(self) -> list[dict]:
        return self._request(
            "GET",
            "/agmarknet/geographies",
        )["data"]

    def markets(
        self,
        commodity_id: int,
        state_id: int,
        district_id: int,
        indicator: str = "price",
    ) -> list[dict]:
        payload = {
            "commodity_id": commodity_id,
            "state_id": state_id,
            "district_id": district_id,
            "indicator": indicator,
        }

        return self._request(
            "POST",
            "/agmarknet/markets",
            json=payload,
        )["data"]

    def prices(
        self,
        commodity_id: int,
        from_date: date,
        to_date: date,
        state_id: int = 0,
        district_ids: list[int] | None = None,
        market_ids: list[int] | None = None,
    ) -> list[dict]:
        payload = {
            "commodity_id": commodity_id,
            "state_id": state_id,
            "from_date": from_date.isoformat(),
            "to_date": to_date.isoformat(),
        }

        if district_ids:
            payload["district_id"] = district_ids

        if market_ids:
            payload["market_id"] = market_ids

        return self._request(
            "POST",
            "/agmarknet/prices",
            json=payload,
        )["data"]

    def quantities(
        self,
        commodity_id: int,
        from_date: date,
        to_date: date,
        state_id: int = 0,
        district_ids: list[int] | None = None,
        market_ids: list[int] | None = None,
    ) -> list[dict]:
        payload = {
            "commodity_id": commodity_id,
            "state_id": state_id,
            "from_date": from_date.isoformat(),
            "to_date": to_date.isoformat(),
        }

        if district_ids:
            payload["district_id"] = district_ids

        if market_ids:
            payload["market_id"] = market_ids

        return self._request(
            "POST",
            "/agmarknet/quantities",
            json=payload,
        )["data"]

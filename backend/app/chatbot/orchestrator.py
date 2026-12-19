
import asyncio
import json

import httpx
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.chatbot.tools import TOOLS, run_tool
from app.core.config import settings
from app.models.models import User


SYSTEM = (
    "You are the Grain Intelligence assistant for farmers, sellers and buyers. "
    "For any listing, price or inquiry data you MUST call a tool. "
    "Never invent prices, quantities, sensor readings, inspection results or certificates. "
    "If a tool returns nothing, say so. AI assessments are not laboratory certifications."
)

FALLBACK_MODEL = "gemini-3.5-flash-lite"
MAX_RETRIES = 3
MAX_TOOL_ROUNDS = 5
RETRYABLE_STATUSES = {500, 502, 503, 504}


def _gemini_schema(schema: dict) -> dict:
    if not isinstance(schema, dict):
        return {}

    result = {}

    if "type" in schema:
        result["type"] = str(schema["type"]).upper()

    if "description" in schema:
        result["description"] = schema["description"]

    if "enum" in schema:
        result["enum"] = schema["enum"]

    if "required" in schema:
        result["required"] = schema["required"]

    if "properties" in schema:
        result["properties"] = {
            name: _gemini_schema(value)
            for name, value in schema["properties"].items()
        }

    if "items" in schema:
        result["items"] = _gemini_schema(schema["items"])

    return result


def _build_gemini_tools() -> list:
    declarations = []

    for tool in TOOLS:
        function = tool.get("function", {})
        parameters = function.get("parameters", {"type": "object"})

        declarations.append({
            "name": function["name"],
            "description": function.get("description", ""),
            "parameters": _gemini_schema(parameters),
        })

    return [{"functionDeclarations": declarations}]


GEMINI_TOOLS = _build_gemini_tools()


def _api_error(response: httpx.Response) -> str:
    try:
        return (
            response.json()
            .get("error", {})
            .get("message")
            or "Gemini API request failed."
        )
    except (ValueError, AttributeError):
        return "Gemini API request failed."


async def _generate_with_fallback(
    client: httpx.AsyncClient,
    headers: dict,
    request_body: dict,
    primary_model: str,
) -> tuple[dict, str]:

    models = list(dict.fromkeys([
        primary_model,
        FALLBACK_MODEL,
    ]))

    last_error = None

    for model in models:
        url = (
            "https://generativelanguage.googleapis.com/v1beta/"
            f"models/{model}:generateContent"
        )

        for attempt in range(MAX_RETRIES):
            try:
                response = await client.post(
                    url,
                    headers=headers,
                    json=request_body,
                )

                if response.is_success:
                    try:
                        return response.json(), model
                    except ValueError:
                        raise HTTPException(
                            503,
                            "Gemini returned an invalid response."
                        )

                if response.status_code not in RETRYABLE_STATUSES:
                    raise HTTPException(
                        response.status_code,
                        _api_error(response),
                    )

                last_error = _api_error(response)

            except httpx.TimeoutException:
                last_error = "Gemini request timed out."

            except httpx.RequestError:
                last_error = "Could not connect to Gemini."

            if attempt < MAX_RETRIES - 1:
                await asyncio.sleep(2 ** attempt)

    raise HTTPException(
        503,
        "The Gemini service is temporarily overloaded. "
        "Automatic retries and the fallback model were unsuccessful. "
        "Please try again shortly."
    )


async def chat(
    db: Session,
    user: User,
    message: str,
    history: list[dict],
    language: str,
) -> dict:

    if not settings.gemini_api_key:
        raise HTTPException(
            503,
            "Gemini is not configured. Add GEMINI_API_KEY to the backend environment.",
        )

    active_model = settings.gemini_model

    contents = []

    for item in history[-10:]:
        role = item.get("role")
        content = item.get("content")

        if role not in ("user", "assistant"):
            continue

        if not isinstance(content, str) or not content.strip():
            continue

        contents.append({
            "role": "model" if role == "assistant" else "user",
            "parts": [{"text": content}],
        })

    contents.append({
        "role": "user",
        "parts": [{"text": message}],
    })

    used: list[str] = []

    headers = {
        "x-goog-api-key": settings.gemini_api_key,
        "Content-Type": "application/json",
    }

    request_body = {
        "systemInstruction": {
            "parts": [{
                "text": f"{SYSTEM} Reply in the language with code '{language}'."
            }]
        },
        "contents": contents,
        "tools": GEMINI_TOOLS,
        "toolConfig": {
            "functionCallingConfig": {
                "mode": "AUTO"
            }
        },
        "generationConfig": {
            "temperature": 0.3,
            "maxOutputTokens": 2048,
        },
    }

    async with httpx.AsyncClient(timeout=90) as client:

        for _ in range(MAX_TOOL_ROUNDS):

            payload, active_model = await _generate_with_fallback(
                client,
                headers,
                request_body,
                active_model,
            )

            candidates = payload.get("candidates") or []

            if not candidates:
                raise HTTPException(
                    503,
                    "Gemini did not return a usable response. Please try again.",
                )

            candidate = candidates[0]
            model_content = candidate.get("content") or {}
            parts = model_content.get("parts") or []

            function_calls = [
                part["functionCall"]
                for part in parts
                if isinstance(part, dict)
                and isinstance(part.get("functionCall"), dict)
            ]

            if not function_calls:
                reply = "\n".join(
                    part["text"]
                    for part in parts
                    if isinstance(part, dict)
                    and isinstance(part.get("text"), str)
                )

                return {
                    "reply": reply or "I could not generate a response.",
                    "provider": "gemini",
                    "model": payload.get("modelVersion", active_model),
                    "tools_used": used,
                }

            # Preserve the exact model-generated function-call message.
            request_body["contents"].append(model_content)

            function_responses = []

            for call in function_calls:
                name = call.get("name", "")
                arguments = call.get("args") or {}

                if not isinstance(arguments, dict):
                    arguments = {}

                used.append(name)

                try:
                    result = run_tool(name, arguments, db, user)
                    result = json.loads(json.dumps(result, default=str))

                except Exception:
                    result = {
                        "error": (
                            "The requested database operation "
                            "could not be completed."
                        )
                    }

                function_response = {
                    "name": name,
                    "response": {
                        "result": result,
                    },
                }

                # Preserve the function-call ID when Gemini supplies one.
                if call.get("id"):
                    function_response["id"] = call["id"]

                function_responses.append({
                    "functionResponse": function_response
                })

            request_body["contents"].append({
                "role": "user",
                "parts": function_responses,
            })

    return {
        "reply": "I could not complete that request. Please rephrase it.",
        "provider": "gemini",
        "model": active_model,
        "tools_used": used,
    }

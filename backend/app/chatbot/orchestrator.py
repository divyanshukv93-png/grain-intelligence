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


def _gemini_schema(schema: dict) -> dict:
    """Convert the existing JSON schema into Gemini's schema format."""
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

    model = settings.gemini_model

    contents = []

    for item in history[-10:]:
        role = item.get("role")
        content = item.get("content")

        if role not in ("user", "assistant") or not isinstance(content, str):
            continue

        if not content.strip():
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

    url = (
        "https://generativelanguage.googleapis.com/v1beta/"
        f"models/{model}:generateContent"
    )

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

        for _ in range(5):

            try:
                response = await client.post(
                    url,
                    headers=headers,
                    json=request_body,
                )

                response.raise_for_status()
                payload = response.json()

            except httpx.HTTPStatusError as exc:
                detail = "Gemini API request failed. Check the API key, model access and quota."

                try:
                    detail = (
                        exc.response.json()
                        .get("error", {})
                        .get("message")
                        or detail
                    )
                except Exception:
                    pass

                status = (
                    exc.response.status_code
                    if exc.response.status_code < 500
                    else 503
                )

                raise HTTPException(status, detail)

            except httpx.HTTPError:
                raise HTTPException(
                    503,
                    "Could not connect to the Gemini API. Please try again.",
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
                if isinstance(part, dict) and "functionCall" in part
            ]

            if not function_calls:
                reply = "\n".join(
                    part["text"]
                    for part in parts
                    if isinstance(part, dict) and isinstance(part.get("text"), str)
                )

                return {
                    "reply": reply or "I could not generate a response.",
                    "provider": "gemini",
                    "model": payload.get("modelVersion", model),
                    "tools_used": used,
                }

            # Preserve the model's function-call message in the conversation.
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
                    # Ensure the result can be represented as JSON.
                    result = json.loads(json.dumps(result, default=str))
                except Exception:
                    result = {
                        "error": "The requested database operation could not be completed."
                    }

                function_responses.append({
                    "functionResponse": {
                        "name": name,
                        "response": {
                            "result": result,
                        },
                    }
                })

            # Gemini expects function responses in a user message.
            request_body["contents"].append({
                "role": "user",
                "parts": function_responses,
            })

    return {
        "reply": "I could not complete that request. Please rephrase it.",
        "provider": "gemini",
        "model": model,
        "tools_used": used,
    }
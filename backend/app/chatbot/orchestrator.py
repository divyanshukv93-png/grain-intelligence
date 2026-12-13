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

async def chat(db: Session, user: User, message: str, history: list[dict], language: str) -> dict:
    if not settings.openai_api_key:
        raise HTTPException(503, "OpenAI is not configured. Add OPENAI_API_KEY to backend/.env and restart the API.")

    messages = [
        {"role": "system", "content": f"{SYSTEM} Reply in the language with code '{language}'."},
        *history[-10:],
        {"role": "user", "content": message},
    ]
    used: list[str] = []
    headers = {"Authorization": f"Bearer {settings.openai_api_key}", "Content-Type": "application/json"}

    async with httpx.AsyncClient(timeout=90) as client:
        for _ in range(5):
            try:
                response = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers=headers,
                    json={"model": settings.openai_model, "messages": messages, "tools": TOOLS, "tool_choice": "auto"},
                )
                response.raise_for_status()
                payload = response.json()
            except httpx.HTTPStatusError as exc:
                detail = "OpenAI API request failed. Check the API key, model access and billing."
                try:
                    detail = exc.response.json().get("error", {}).get("message") or detail
                except Exception:
                    pass
                raise HTTPException(exc.response.status_code if exc.response.status_code < 500 else 503, detail)
            except httpx.HTTPError:
                raise HTTPException(503, "Could not connect to the OpenAI API. Check your internet connection and try again.")

            choice = (payload.get("choices") or [{}])[0]
            assistant_message = choice.get("message") or {}
            calls = assistant_message.get("tool_calls") or []
            if not calls:
                return {"reply": assistant_message.get("content") or "I could not generate a response.", "provider": "openai", "model": settings.openai_model, "tools_used": used}

            messages.append(assistant_message)
            for call in calls:
                function = call.get("function") or {}
                name = function.get("name", "")
                try:
                    arguments = json.loads(function.get("arguments") or "{}")
                except (TypeError, json.JSONDecodeError):
                    arguments = {}
                used.append(name)
                result = run_tool(name, arguments, db, user)
                messages.append({"role": "tool", "tool_call_id": call["id"], "content": json.dumps(result, default=str)})

    return {"reply": "I could not complete that request. Please rephrase it.", "provider": "openai", "model": settings.openai_model, "tools_used": used}

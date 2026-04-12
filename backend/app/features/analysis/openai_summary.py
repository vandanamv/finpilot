from __future__ import annotations

import json
import os
from typing import Any

try:
    from openai import OpenAI
except ImportError:  # pragma: no cover - optional dependency at runtime
    OpenAI = None


def generate_openai_coach_summary(
    *,
    goal: str,
    user_query: str,
    summary: dict[str, Any],
    recommendation: dict[str, Any],
    memory: dict[str, Any],
    fraud_detected: bool,
) -> dict[str, str] | None:
    api_key = os.getenv("OPENROUTER_API_KEY")
    if not api_key or OpenAI is None:
        return None

    model = os.getenv("OPENROUTER_SUMMARY_MODEL", "openai/gpt-4.1-mini")
    client = OpenAI(
        api_key=api_key,
        base_url="https://openrouter.ai/api/v1",
    )

    system_prompt = (
        "You are a finance expert assistant for gig workers. "
        "Answer the user's finance question directly using only the provided JSON state. "
        "Be practical across budgeting, cash flow, savings, spending pressure, goal tracking, volatility, and fraud situations. "
        "Do not invent transactions, balances, policies, bank rules, legal claims, or regulations. "
        "If the data is insufficient for part of the question, say that clearly and answer from what is known. "
        "If fraud_detected is true, prioritize wallet safety and calm recovery guidance before optimization advice. "
        "Write 3-5 concise sentences, grounded in the numbers, with a supportive expert tone."
    )

    payload = {
        "user_query": user_query,
        "goal": goal,
        "fraud_detected": fraud_detected,
        "summary": summary,
        "recommendation": {
            "daily_budget": recommendation.get("daily_budget"),
            "weekly_insight": recommendation.get("weekly_insight"),
            "savings_plan": recommendation.get("savings_plan"),
            "fraud_alert": recommendation.get("fraud_alert"),
            "action_steps": recommendation.get("action_steps", [])[:3],
        },
        "memory": {
            "trend_hint": memory.get("trend_hint"),
            "recent_runs": memory.get("recent_runs", [])[:2],
        },
    }

    response = client.responses.create(
        model=model,
        input=[
            {"role": "system", "content": system_prompt},
            {
                "role": "user",
                "content": (
                    "Answer the finance question from this state payload:\n"
                    f"{json.dumps(payload, ensure_ascii=True)}"
                ),
            },
        ],
        max_output_tokens=140,
        extra_headers={
            "HTTP-Referer": os.getenv("OPENROUTER_SITE_URL", "http://localhost:8000"),
            "X-Title": os.getenv("OPENROUTER_APP_NAME", "Pulse Financial Wellness Agent"),
        },
    )

    text = getattr(response, "output_text", "") or ""
    cleaned = text.strip()
    if not cleaned:
        return None

    return {
        "text": cleaned,
        "model": model,
        "provider": "openrouter",
    }

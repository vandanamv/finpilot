from __future__ import annotations

import re
from collections import Counter

from .schemas import ReasoningStep, Transaction


AMOUNT_PATTERN = re.compile("(?:\\u20B9|rs\\.?\\s*|inr\\s*)([\\d,]+(?:\\.\\d+)?)", re.IGNORECASE)


def parse_transaction(message: str) -> Transaction:
    match = AMOUNT_PATTERN.search(message)
    amount = float(match.group(1).replace(",", "")) if match else 0.0
    lower_message = message.lower()

    transaction_type = "credit" if "credited" in lower_message else "debit"
    source = None
    category = None

    if transaction_type == "credit":
        parts = re.split(r"from", message, flags=re.IGNORECASE)
        source = parts[1].strip() if len(parts) > 1 else "Gig platform"
    else:
        category = classify_expense(lower_message)
        source = category

    suspicious = detect_fraud_signal(amount, lower_message)

    return Transaction(
        raw=message,
        type=transaction_type,
        amount=amount,
        source=source,
        category=category,
        suspicious=suspicious,
    )


def classify_expense(message: str) -> str:
    category_map = {
        "fuel": ["fuel", "petrol", "diesel"],
        "food": ["food", "tea", "snacks", "delivery"],
        "rent": ["rent"],
        "maintenance": ["maintenance", "repair", "service"],
        "groceries": ["groceries"],
    }
    for category, keywords in category_map.items():
        if any(keyword in message for keyword in keywords):
            return category
    return "other"


def detect_fraud_signal(amount: float, message: str) -> bool:
    suspicious_keywords = ["unknown", "overseas", "casino"]
    return amount > 5000 or any(keyword in message for keyword in suspicious_keywords)


def analyze_transactions(transactions: list[Transaction], goal: str) -> tuple[dict, dict, list[ReasoningStep]]:
    income = sum(item.amount for item in transactions if item.type == "credit")
    expenses = sum(item.amount for item in transactions if item.type == "debit")
    burn_rate = round(expenses / max(len([x for x in transactions if x.type == "debit"]), 1), 2)
    savings_projection = max(income - expenses, 0)
    goal_amount = extract_goal_amount(goal)
    savings_gap = max(goal_amount - savings_projection, 0)
    expense_categories = Counter(item.category for item in transactions if item.category)
    fuel_spend = sum(item.amount for item in transactions if item.category == "fuel")
    income_values = [item.amount for item in transactions if item.type == "credit"]
    income_variability = round((max(income_values) - min(income_values)) if len(income_values) > 1 else 0, 2)
    suspicious = [item for item in transactions if item.suspicious]

    daily_budget = round(max((income - expenses) / 30, 0), 2)
    high_risk = savings_gap > 0 and fuel_spend > max(expenses * 0.3, 1)

    summary = {
        "total_income": income,
        "total_expenses": expenses,
        "burn_rate": burn_rate,
        "savings_projection": savings_projection,
        "savings_gap": savings_gap,
        "income_variability": income_variability,
        "high_risk": high_risk,
    }

    recommendation = {
        "one_line_pitch": "An AI agent that understands your income patterns, predicts risks, and actively guides you to financial stability - not just tracks your money.",
        "daily_budget": daily_budget,
        "weekly_insight": build_weekly_insight(fuel_spend, expenses, goal_amount),
        "savings_plan": build_savings_plan(savings_gap, goal_amount),
        "fraud_alert": build_fraud_alert(suspicious),
        "action_steps": build_action_steps(savings_gap, suspicious),
    }

    reasoning_log = [
        ReasoningStep(step="Step 1", detail=f"Parsed {len(transactions)} transactions from input data."),
        ReasoningStep(step="Step 2", detail=f"Classified expenses into {', '.join(sorted(expense_categories.keys()) or ['other'])}."),
        ReasoningStep(step="Step 3", detail=f"Calculated total income Rs {income:,.0f} and expenses Rs {expenses:,.0f}."),
        ReasoningStep(step="Step 4", detail=f"Detected fuel spending of Rs {fuel_spend:,.0f} and burn rate of Rs {burn_rate:,.0f} per debit transaction."),
        ReasoningStep(step="Step 5", detail="Identified risk of missing the savings goal." if savings_gap > 0 else "Savings goal is currently on track."),
        ReasoningStep(step="Step 6", detail=f"Suggested a daily budget of Rs {daily_budget:,.0f} and targeted spend reduction."),
        ReasoningStep(step="Step 7", detail=f"Updated savings projection to Rs {savings_projection:,.0f}."),
    ]

    return summary, recommendation, reasoning_log


def extract_goal_amount(goal: str) -> float:
    match = AMOUNT_PATTERN.search(goal.lower())
    return float(match.group(1).replace(",", "")) if match else 10000.0


def build_weekly_insight(fuel_spend: float, expenses: float, goal_amount: float) -> str:
    if expenses and fuel_spend / expenses >= 0.3:
        return f"Your fuel costs are driving over 30% of spend. Consider capping daily travel spend so you stay on track for Rs {goal_amount:,.0f}."
    return f"Your expense mix looks manageable this week. Maintain discipline to stay on track for Rs {goal_amount:,.0f}."


def build_savings_plan(savings_gap: float, goal_amount: float) -> str:
    if savings_gap > 0:
        weekly_target = round(savings_gap / 4, 2)
        return f"You are short by Rs {savings_gap:,.0f}. Redirect at least Rs {weekly_target:,.0f} per week into savings to hit Rs {goal_amount:,.0f}."
    return f"You are on pace for the Rs {goal_amount:,.0f} goal. Preserve the current spending pattern and build an emergency buffer."


def build_fraud_alert(suspicious: list[Transaction]) -> str | None:
    if not suspicious:
        return None
    return "Unusual transaction detected. Freeze the payment instrument, verify merchant identity, and contact support immediately."


def build_action_steps(savings_gap: float, suspicious: list[Transaction]) -> list[str]:
    actions = [
        "Review daily fuel spend before the evening peak shift.",
        "Move a fixed amount into savings immediately after each large credit.",
        "Check the weekly dashboard every Sunday to reset budget limits.",
    ]
    if savings_gap > 0:
        actions.append("Trim non-essential food and convenience spend until the savings gap narrows.")
    if suspicious:
        actions.append("Mark suspicious transactions for manual review and confirm whether the merchant is trusted.")
    return actions

from __future__ import annotations

import re
from collections import Counter

from ...core.schemas import ManualTransactionRecord, ReasoningStep, Transaction


AMOUNT_PATTERN = re.compile(
    r"(?P<currency>sgd|s\$)\s*(?P<amount>[\d,]+(?:\.\d+)?)",
    re.IGNORECASE,
)

CURRENCY_SYMBOLS = {
    "SGD": "SGD",
}

DEFAULT_GOAL_AMOUNTS = {
    "SGD": 1500.0,
}


def normalize_currency(raw: str | None, fallback_currency: str = "SGD") -> str:
    if not raw:
        return fallback_currency
    token = raw.strip().lower()
    if token in {"sgd", "s$"}:
        return "SGD"
    return fallback_currency


def format_currency_amount(amount: float, currency: str, decimals: int = 0) -> str:
    return f"{CURRENCY_SYMBOLS.get(currency, currency)} {amount:,.{max(decimals, 0)}f}"


def extract_amount_and_currency(text: str, fallback_currency: str = "SGD") -> tuple[float, str]:
    match = AMOUNT_PATTERN.search(text)
    if not match:
        return 0.0, fallback_currency
    currency = normalize_currency(match.group("currency"), fallback_currency)
    amount = float(match.group("amount").replace(",", ""))
    return amount, currency


def extract_goal_details(goal: str, fallback_currency: str = "SGD") -> tuple[float, str]:
    amount, currency = extract_amount_and_currency(goal, fallback_currency)
    if amount <= 0:
        currency = fallback_currency
        amount = DEFAULT_GOAL_AMOUNTS[currency]
    return amount, currency


def extract_goal_amount(goal: str, fallback_currency: str = "SGD") -> float:
    return extract_goal_details(goal, fallback_currency)[0]


def classify_expense(message: str) -> str:
    category_map = {
        "fuel": ["fuel", "petrol", "diesel"],
        "food": ["food", "tea", "snacks", "coffee", "breakfast"],
        "rent": ["rent"],
        "maintenance": ["maintenance", "repair", "service", "tyre", "cleaning"],
        "groceries": ["groceries"],
        "utilities": ["utilities", "phone", "bill", "recharge", "data"],
        "transport": ["parking", "toll", "transport"],
        "health": ["medicine", "medicines"],
    }
    for category, keywords in category_map.items():
        if any(keyword in message for keyword in keywords):
            return category
    return "other"


def fraud_amount_threshold(currency: str) -> float:
    return 5000.0


def detect_fraud_signal(amount: float, message: str, currency: str = "SGD") -> bool:
    suspicious_keywords = ["unknown", "overseas", "casino", "unrecognized"]
    return amount >= fraud_amount_threshold(currency) or any(keyword in message for keyword in suspicious_keywords)


def parse_transaction(message: str, fallback_currency: str = "SGD", origin: str = "scenario") -> Transaction:
    amount, currency = extract_amount_and_currency(message, fallback_currency)
    lower_message = message.lower()

    transaction_type = "credit" if any(token in lower_message for token in ["credited", "credit", "cash in"]) else "debit"
    source = None
    category = None

    if transaction_type == "credit":
        parts = re.split(r"from", message, flags=re.IGNORECASE)
        source = parts[1].strip() if len(parts) > 1 else "Gig platform"
    else:
        category = classify_expense(lower_message)
        source = category

    suspicious = detect_fraud_signal(amount, lower_message, currency)

    return Transaction(
        raw=message,
        type=transaction_type,
        amount=amount,
        currency=currency,
        source=source,
        category=category,
        suspicious=suspicious,
        origin=origin,
    )


def format_manual_transaction_message(entry: ManualTransactionRecord) -> str:
    amount_text = format_currency_amount(entry.amount, entry.currency, decimals=2)
    detail = entry.note.strip() or ("cash on hand" if entry.entry_type == "credit" else "manual expense")
    if entry.entry_type == "credit":
        return f"{amount_text} credited from {detail}"
    return f"{amount_text} spent on {detail}"


def analyze_transactions(transactions: list[Transaction], goal: str, fallback_currency: str) -> tuple[dict, dict, list[ReasoningStep]]:
    goal_amount, currency = extract_goal_details(goal, fallback_currency)
    income = round(sum(item.amount for item in transactions if item.type == "credit"), 2)
    expenses = round(sum(item.amount for item in transactions if item.type == "debit"), 2)
    debit_count = max(len([item for item in transactions if item.type == "debit"]), 1)
    burn_rate = round(expenses / debit_count, 2)
    savings_projection = round(max(income - expenses, 0), 2)
    cash_on_hand = round(income - expenses, 2)
    savings_gap = round(max(goal_amount - savings_projection, 0), 2)
    expense_categories = Counter(item.category for item in transactions if item.category)
    fuel_spend = round(sum(item.amount for item in transactions if item.category == "fuel"), 2)
    income_values = [item.amount for item in transactions if item.type == "credit"]
    income_variability = round((max(income_values) - min(income_values)) if len(income_values) > 1 else 0, 2)
    suspicious = [item for item in transactions if item.suspicious]

    daily_budget = round(max(cash_on_hand / 30, 0), 2)
    high_risk = savings_gap > 0 and fuel_spend > max(expenses * 0.3, 1)

    summary = {
        "currency": currency,
        "goal_amount": goal_amount,
        "total_income": income,
        "total_expenses": expenses,
        "burn_rate": burn_rate,
        "savings_projection": savings_projection,
        "cash_on_hand": cash_on_hand,
        "savings_gap": savings_gap,
        "income_variability": income_variability,
        "high_risk": high_risk,
    }

    recommendation = {
        "one_line_pitch": "A finance coach that combines deterministic scenario analysis with optional LLM wording, while keeping every recommendation grounded in the ledger.",
        "daily_budget": daily_budget,
        "weekly_insight": build_weekly_insight(fuel_spend, expenses, goal_amount, currency),
        "savings_plan": build_savings_plan(savings_gap, goal_amount, currency),
        "fraud_alert": build_fraud_alert(suspicious),
        "action_steps": build_action_steps(savings_gap, suspicious),
    }

    reasoning_log = [
        ReasoningStep(step="Step 1", detail=f"Parsed {len(transactions)} combined scenario and manual transaction(s)."),
        ReasoningStep(step="Step 2", detail=f"Classified expenses into {', '.join(sorted(expense_categories.keys()) or ['other'])}."),
        ReasoningStep(
            step="Step 3",
            detail=(
                f"Calculated total income {format_currency_amount(income, currency)} and expenses "
                f"{format_currency_amount(expenses, currency)}."
            ),
        ),
        ReasoningStep(
            step="Step 4",
            detail=(
                f"Detected fuel spending of {format_currency_amount(fuel_spend, currency)} and burn rate of "
                f"{format_currency_amount(burn_rate, currency)} per debit transaction."
            ),
        ),
        ReasoningStep(
            step="Step 5",
            detail="Identified risk of missing the savings goal." if savings_gap > 0 else "Savings goal is currently on track.",
        ),
        ReasoningStep(
            step="Step 6",
            detail=f"Suggested a daily budget of {format_currency_amount(daily_budget, currency)} and targeted spend reduction.",
        ),
        ReasoningStep(step="Step 7", detail=f"Updated savings projection to {format_currency_amount(savings_projection, currency)}."),
    ]

    return summary, recommendation, reasoning_log


def build_weekly_insight(fuel_spend: float, expenses: float, goal_amount: float, currency: str) -> str:
    if expenses and fuel_spend / expenses >= 0.3:
        return (
            "Fuel is driving over 30% of current spend. Cap daily travel costs and protect room for "
            f"the {format_currency_amount(goal_amount, currency)} goal."
        )
    return (
        "The current expense mix looks manageable. Maintain discipline to stay on track for "
        f"{format_currency_amount(goal_amount, currency)}."
    )


def build_savings_plan(savings_gap: float, goal_amount: float, currency: str) -> str:
    if savings_gap > 0:
        weekly_target = round(savings_gap / 4, 2)
        return (
            f"You are short by {format_currency_amount(savings_gap, currency)}. Redirect at least "
            f"{format_currency_amount(weekly_target, currency)} per week into savings to hit "
            f"{format_currency_amount(goal_amount, currency)}."
        )
    return (
        f"You are on pace for {format_currency_amount(goal_amount, currency)}. Preserve the current spending pattern "
        "and build an emergency buffer."
    )


def build_fraud_alert(suspicious: list[Transaction]) -> str | None:
    if not suspicious:
        return None
    return "Unusual transaction detected. Freeze the payment instrument, verify merchant identity, and confirm the charge manually."


def build_action_steps(savings_gap: float, suspicious: list[Transaction]) -> list[str]:
    actions = [
        "Review transport and fuel spend before the next peak shift.",
        "Move a fixed amount into savings immediately after each large credit.",
        "Check the weekly dashboard every Sunday to reset budget limits.",
    ]
    if savings_gap > 0:
        actions.append("Trim non-essential food and convenience spend until the savings gap narrows.")
    if suspicious:
        actions.append("Mark suspicious transactions for manual review and confirm whether the merchant is trusted.")
    return actions

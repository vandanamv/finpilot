from __future__ import annotations

from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from ...core.schemas import ReasoningStep, Transaction
from .openai_summary import generate_openai_coach_summary
from .services import (
    analyze_transactions,
    build_action_steps,
    build_fraud_alert,
    build_savings_plan,
    build_weekly_insight,
    detect_fraud_signal,
    extract_goal_amount,
    parse_transaction,
)


class AgentState(TypedDict, total=False):
    scenario_id: str
    currency: str
    goal: str
    raw_messages: list[str]
    user_query: str
    memory_context: list[dict]
    parsed_transactions: list[Transaction]
    summary: dict
    recommendation: dict
    fraud_summary: dict
    reasoning_log: list[ReasoningStep]
    memory: dict
    guardrails: dict
    analysis_method: str
    llm_used: bool


def parse_messages_node(state: AgentState) -> AgentState:
    transactions = [parse_transaction(message, state["currency"]) for message in state["raw_messages"]]
    return {
        "parsed_transactions": transactions,
        "reasoning_log": [
            ReasoningStep(
                step="Step 1",
                detail=f"Parsed {len(transactions)} transactions from input data.",
            )
        ],
    }


def memory_context_node(state: AgentState) -> AgentState:
    memory_context = state.get("memory_context", [])
    memory = {
        "recent_runs": memory_context,
        "runs_available": len(memory_context),
        "trend_hint": build_trend_hint(memory_context),
    }
    reasoning_log = [
        *state.get("reasoning_log", []),
        ReasoningStep(
            step="Memory",
            detail=f"Loaded {len(memory_context)} recent run(s) from SQLite memory for context.",
        ),
    ]
    return {"memory": memory, "reasoning_log": reasoning_log}


def analyze_finances_node(state: AgentState) -> AgentState:
    transactions = state["parsed_transactions"]
    summary, recommendation, generated_log = analyze_transactions(transactions, state["goal"], state["currency"])
    category_steps = [step for step in generated_log if step.step != "Step 1"]
    return {
        "summary": summary,
        "recommendation": recommendation,
        "reasoning_log": state["reasoning_log"] + category_steps,
    }


def fraud_detection_node(state: AgentState) -> AgentState:
    transactions = state["parsed_transactions"]
    suspicious_transactions = [
        transaction for transaction in transactions
        if transaction.suspicious or detect_fraud_signal(transaction.amount, transaction.raw.lower(), transaction.currency)
    ]
    fraud_summary = {
        "count": len(suspicious_transactions),
        "transactions": suspicious_transactions,
        "has_fraud_risk": len(suspicious_transactions) > 0,
    }
    return {"fraud_summary": fraud_summary}


def route_after_fraud_check(state: AgentState) -> str:
    return "generate_recovery_plan" if state["fraud_summary"]["has_fraud_risk"] else "generate_coaching"


def coaching_node(state: AgentState) -> AgentState:
    summary = dict(state["summary"])
    recommendation = dict(state["recommendation"])
    fraud_summary = state["fraud_summary"]
    goal_amount = extract_goal_amount(state["goal"], state["currency"])
    suspicious_transactions = fraud_summary["transactions"]

    recommendation["weekly_insight"] = build_weekly_insight(
        sum(item.amount for item in state["parsed_transactions"] if item.category == "fuel"),
        summary["total_expenses"],
        goal_amount,
        state["currency"],
    )
    recommendation["savings_plan"] = build_savings_plan(summary["savings_gap"], goal_amount, state["currency"])
    recommendation["fraud_alert"] = build_fraud_alert(suspicious_transactions)
    recommendation["action_steps"] = build_action_steps(summary["savings_gap"], suspicious_transactions)

    reasoning_log = list(state["reasoning_log"])
    if fraud_summary["has_fraud_risk"]:
        reasoning_log.append(
            ReasoningStep(
                step="Step 8",
                detail=f"Flagged {fraud_summary['count']} suspicious transaction(s) and added recovery steps.",
            )
        )
    else:
        reasoning_log.append(
            ReasoningStep(
                step="Step 8",
                detail="No suspicious merchant or abnormal amount spike was detected in this run.",
            )
        )

    return {
        "recommendation": recommendation,
        "reasoning_log": reasoning_log,
    }


def recovery_node(state: AgentState) -> AgentState:
    summary = dict(state["summary"])
    recommendation = dict(state["recommendation"])
    fraud_summary = state["fraud_summary"]
    suspicious_transactions = fraud_summary["transactions"]
    goal_amount = extract_goal_amount(state["goal"], state["currency"])
    currency = state["currency"]

    summary["high_risk"] = True
    recommendation["daily_budget"] = round(max(recommendation["daily_budget"] * 0.85, 0), 2)
    recommendation["weekly_insight"] = (
        f"Fraud risk has priority. Freeze risky payment methods first, then preserve only essential spend while you protect your {currency} {goal_amount:,.0f} goal."
    )
    recommendation["savings_plan"] = (
        f"Temporarily move to a protection-first plan: verify suspicious transactions, preserve cash, and resume progress toward {currency} {goal_amount:,.0f} once the wallet is safe."
    )
    recommendation["fraud_alert"] = build_fraud_alert(suspicious_transactions)
    recommendation["action_steps"] = [
        "Freeze the card or wallet linked to the suspicious merchant immediately.",
        "Mark the transaction for review and confirm whether the merchant is trusted.",
        "Preserve cash for fuel, groceries, and rent until the dispute is resolved.",
        *build_action_steps(summary["savings_gap"], suspicious_transactions),
    ]

    reasoning_log = list(state["reasoning_log"])
    reasoning_log.append(
        ReasoningStep(
            step="Step 8",
            detail=f"Fraud route activated for {fraud_summary['count']} suspicious transaction(s); recovery guidance took priority over normal coaching.",
        )
    )

    return {
        "summary": summary,
        "recommendation": recommendation,
        "reasoning_log": reasoning_log,
    }


def coach_summary_node(state: AgentState) -> AgentState:
    summary = dict(state["summary"])
    recommendation = dict(state["recommendation"])
    memory = state.get("memory", {})
    reasoning_log = list(state.get("reasoning_log", []))

    openai_summary = None
    try:
        openai_summary = generate_openai_coach_summary(
            goal=state["goal"],
            user_query=state["user_query"],
            summary=summary,
            recommendation=recommendation,
            memory=memory,
            fraud_detected=bool(state["fraud_summary"]["has_fraud_risk"]),
        )
    except Exception as exc:
        reasoning_log.append(
            ReasoningStep(
                step="Summary",
                detail=f"OpenAI summary fallback activated after API error: {exc.__class__.__name__}.",
            )
        )

    if openai_summary:
        recommendation["coach_summary"] = openai_summary["text"]
        recommendation["expert_answer"] = openai_summary["text"]
        recommendation["coach_summary_source"] = openai_summary.get("provider", "openrouter")
        recommendation["coach_summary_model"] = openai_summary["model"]
        analysis_method = "hybrid_structured_plus_llm_wording"
        llm_used = True
        reasoning_log.append(
            ReasoningStep(
                step="Summary",
                detail=f"Generated the final coach summary through OpenRouter using model {openai_summary['model']}.",
            )
        )
    else:
        recommendation["coach_summary"] = build_coach_summary(
            goal=state["goal"],
            user_query=state["user_query"],
            summary=summary,
            recommendation=recommendation,
            memory=memory,
        )
        recommendation["expert_answer"] = recommendation["coach_summary"]
        recommendation["coach_summary_source"] = "deterministic"
        analysis_method = "deterministic"
        llm_used = False
        reasoning_log.append(
            ReasoningStep(
                step="Summary",
                detail="Used the deterministic summary fallback because OpenRouter credentials were not configured.",
            )
        )

    return {
        "recommendation": recommendation,
        "reasoning_log": reasoning_log,
        "analysis_method": analysis_method,
        "llm_used": llm_used,
    }


def guardrails_node(state: AgentState) -> AgentState:
    summary = state["summary"]
    recommendation = state["recommendation"]
    parsed_transactions = state["parsed_transactions"]
    suspicious_count = sum(1 for transaction in parsed_transactions if transaction.suspicious)

    confidence_score = 0.62
    confidence_score += 0.1 if len(parsed_transactions) >= 8 else 0
    confidence_score += 0.08 if summary["total_income"] > 0 else 0
    confidence_score += 0.06 if summary["total_expenses"] > 0 else 0
    confidence_score -= 0.1 if recommendation.get("fraud_alert") else 0
    confidence_score = round(max(0.2, min(confidence_score, 0.95)), 2)

    confidence_label = "High" if confidence_score >= 0.8 else "Medium" if confidence_score >= 0.6 else "Low"
    guardrails = {
        "confidence_score": confidence_score,
        "confidence_label": confidence_label,
        "analysis_method": state.get("analysis_method", "deterministic"),
        "llm_used": bool(state.get("llm_used")),
        "deterministic_basis": [
            "scenario transaction parsing",
            "cash ledger balance injection",
            "goal amount extraction",
            "fraud keyword and threshold checks",
        ],
        "rule_based_inputs": [
            "transaction parsing",
            "expense categorization",
            "goal amount extraction",
            "fraud threshold checks",
        ],
        "advisory_only": True,
        "human_review_required": bool(recommendation.get("fraud_alert")) or suspicious_count > 0,
        "guardrail_notes": [
            "The agent only produces suggestions and does not move money.",
            "Fraud alerts are conservative and should be manually confirmed.",
            "Savings advice is grounded in parsed transactions and simple rules.",
        ],
    }
    return {"guardrails": guardrails}


def build_financial_agent():
    graph = StateGraph(AgentState)
    graph.add_node("parse_messages", parse_messages_node)
    graph.add_node("load_memory_context", memory_context_node)
    graph.add_node("analyze_finances", analyze_finances_node)
    graph.add_node("fraud_detection", fraud_detection_node)
    graph.add_node("generate_coaching", coaching_node)
    graph.add_node("generate_recovery_plan", recovery_node)
    graph.add_node("generate_coach_summary", coach_summary_node)
    graph.add_node("attach_guardrails", guardrails_node)

    graph.add_edge(START, "parse_messages")
    graph.add_edge("parse_messages", "load_memory_context")
    graph.add_edge("load_memory_context", "analyze_finances")
    graph.add_edge("analyze_finances", "fraud_detection")
    graph.add_conditional_edges(
        "fraud_detection",
        route_after_fraud_check,
        {
            "generate_coaching": "generate_coaching",
            "generate_recovery_plan": "generate_recovery_plan",
        },
    )
    graph.add_edge("generate_coaching", "generate_coach_summary")
    graph.add_edge("generate_recovery_plan", "generate_coach_summary")
    graph.add_edge("generate_coach_summary", "attach_guardrails")
    graph.add_edge("attach_guardrails", END)

    return graph.compile()


financial_agent = build_financial_agent()


def build_trend_hint(memory_context: list[dict]) -> str:
    if not memory_context:
        return "No prior runs yet. This is the baseline analysis."
    latest = memory_context[0]
    if latest["fraud_flag"]:
        return "Recent history shows fraud-sensitive behavior, so recovery guidance should stay conservative."
    return "Recent history suggests the next recommendation can compare against prior savings projections."


def build_coach_summary(goal: str, user_query: str, summary: dict, recommendation: dict, memory: dict) -> str:
    currency = summary.get("currency", "SGD")
    goal_amount = extract_goal_amount(goal, currency)
    savings_projection = summary["savings_projection"]
    gap = summary["savings_gap"]
    fraud_alert = recommendation.get("fraud_alert")
    recent_runs = memory.get("recent_runs", [])
    daily_budget = recommendation.get("daily_budget", 0)
    weekly_insight = recommendation.get("weekly_insight", "")
    savings_plan = recommendation.get("savings_plan", "")

    memory_phrase = ""
    if recent_runs:
        latest_projection = recent_runs[0]["savings_projection"]
        if savings_projection > latest_projection:
            memory_phrase = " Compared with the recent run history, your projected savings have improved."
        elif savings_projection < latest_projection:
            memory_phrase = " Compared with the recent run history, your projected savings have softened."

    if fraud_alert:
        return (
            "The highest-priority answer is that suspicious activity was detected, so move into protection mode first. "
            f"Freeze the payment instrument, verify the merchant, and preserve cash for essentials while protecting progress toward the {currency} {goal_amount:,.0f} target. "
            f"{recommendation.get('fraud_alert')}"
            f"{memory_phrase}"
        )

    if gap > 0:
        return (
            f"You are projected to save {currency} {savings_projection:,.0f}, which is {currency} {gap:,.0f} short of the {currency} {goal_amount:,.0f} goal. "
            f"A practical next move is to hold daily variable spending near {currency} {daily_budget:,.0f}. {weekly_insight} {savings_plan}"
            f"{memory_phrase}"
        )

    return (
        f"You are on track for the {currency} {goal_amount:,.0f} goal with projected savings of {currency} {savings_projection:,.0f}. "
        f"The best next step is to keep spending disciplined around the current daily budget of {currency} {daily_budget:,.0f} and preserve the surplus as a buffer."
        f"{memory_phrase}"
    )

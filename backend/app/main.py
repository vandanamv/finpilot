from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from pathlib import Path

from .core.schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    ManualTransactionCreate,
    ManualTransactionRecord,
    ManualTransactionUpdate,
    ScenarioDefinition,
)
from .features.analysis.services import format_manual_transaction_message
from .features.analysis.graph import financial_agent
from .features.ledger.db import (
    create_manual_transaction,
    delete_manual_transaction,
    get_cash_on_hand,
    init_db,
    list_manual_transactions,
    load_recent_runs,
    save_run,
    update_manual_transaction,
)
from .features.ledger.mutations import parse_ledger_mutations, summarize_mutation_entries
from .features.scenarios.catalog import get_scenario_or_none, list_scenarios

BASE_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BASE_DIR / ".env")
load_dotenv()

app = FastAPI(title="Grab Financial Wellness Agent API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

init_db()

@app.get("/api/health")
def health() -> dict:
    return {"status": "ok"}

@app.get("/api/scenarios", response_model=list[ScenarioDefinition])
def get_scenarios() -> list[ScenarioDefinition]:
    return list_scenarios()

@app.get("/api/scenarios/{scenario_id}/runs")
def get_runs(scenario_id: str) -> dict:
    scenario = get_scenario_or_none(scenario_id)
    if scenario is None:
        raise HTTPException(status_code=404, detail="Unknown scenario id.")
    return {"scenario_id": scenario_id, "currency": scenario["currency"], "recent_runs": load_recent_runs(scenario_id)}

@app.get("/api/scenarios/{scenario_id}/transactions", response_model=list[ManualTransactionRecord])
def get_transactions(scenario_id: str) -> list[ManualTransactionRecord]:
    scenario = get_scenario_or_none(scenario_id)
    if scenario is None:
        raise HTTPException(status_code=404, detail="Unknown scenario id.")
    return list_manual_transactions(scenario_id)

@app.post("/api/scenarios/{scenario_id}/transactions", response_model=ManualTransactionRecord)
def create_transaction(scenario_id: str, request: ManualTransactionCreate) -> ManualTransactionRecord:
    try:
        return create_manual_transaction(scenario_id, request)
    except ValueError as exc:
        message = str(exc)
        status_code = 404 if "Unknown scenario" in message else 422
        raise HTTPException(status_code=status_code, detail=message) from exc

@app.patch("/api/scenarios/{scenario_id}/transactions/{transaction_id}", response_model=ManualTransactionRecord)
def patch_transaction(scenario_id: str, transaction_id: int, request: ManualTransactionUpdate) -> ManualTransactionRecord:
    try:
        updated = update_manual_transaction(scenario_id, transaction_id, request)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if updated is None:
        raise HTTPException(status_code=404, detail="Manual transaction not found.")
    return updated

@app.delete("/api/scenarios/{scenario_id}/transactions/{transaction_id}")
def remove_transaction(scenario_id: str, transaction_id: int) -> dict:
    scenario = get_scenario_or_none(scenario_id)
    if scenario is None:
        raise HTTPException(status_code=404, detail="Unknown scenario id.")
    deleted = delete_manual_transaction(scenario_id, transaction_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Manual transaction not found.")
    return {"status": "deleted", "id": transaction_id}

@app.post("/api/analyze", response_model=AnalyzeResponse)
def analyze(request: AnalyzeRequest) -> AnalyzeResponse:
    scenario = get_scenario_or_none(request.scenario_id)
    if scenario is None:
        raise HTTPException(status_code=404, detail="Unknown scenario id.")

    mutation_result = parse_ledger_mutations(request.user_query)
    operation_result = None
    if mutation_result["kind"] == "mutation":
        for entry in mutation_result["entries"]:
            create_manual_transaction(
                request.scenario_id,
                ManualTransactionCreate(
                    entry_type=entry["entry_type"],
                    amount=entry["amount"],
                    currency=scenario["currency"],
                    note=entry.get("note", ""),
                    origin=entry.get("origin"),
                    metadata=entry.get("metadata"),
                ),
            )
        operation_result = {
            "status": "applied",
            "count": len(mutation_result["entries"]),
            "message": summarize_mutation_entries(mutation_result["entries"], scenario["currency"]),
        }

    manual_transactions = list_manual_transactions(request.scenario_id)
    effective_messages = [
        *scenario["messages"],
        *[format_manual_transaction_message(entry) for entry in reversed(manual_transactions)],
        *[message.strip() for message in request.raw_messages if message.strip()],
    ]

    result = financial_agent.invoke(
        {
            "scenario_id": request.scenario_id,
            "currency": scenario["currency"],
            "goal": request.goal,
            "raw_messages": effective_messages,
            "user_query": request.user_query,
            "memory_context": load_recent_runs(request.scenario_id),
        }
    )
    if request.persist_run:
        save_run(request.scenario_id, request.goal, scenario["currency"], result["summary"], result["recommendation"], result["guardrails"])
    updated_memory = {**result["memory"], "recent_runs": load_recent_runs(request.scenario_id)}
    return AnalyzeResponse(
        scenario_id=request.scenario_id,
        currency=scenario["currency"],
        cash_on_hand=result["summary"].get("cash_on_hand", 0) + get_cash_on_hand(request.scenario_id),
        parsed_transactions=result["parsed_transactions"],
        summary=result["summary"],
        recommendation=result["recommendation"],
        reasoning_log=result["reasoning_log"],
        memory=updated_memory,
        guardrails=result["guardrails"],
        operation_result=operation_result,
        needs_confirmation=(
            {"question": mutation_result["question"], "options": mutation_result["options"]}
            if mutation_result["kind"] == "clarify"
            else None
        ),
        manual_transactions=manual_transactions,
    )

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from pathlib import Path

from .db import init_db, load_recent_runs, save_run
from .schemas import AnalyzeRequest, AnalyzeResponse
from .graph import financial_agent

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


@app.post("/api/analyze", response_model=AnalyzeResponse)
def analyze(request: AnalyzeRequest) -> AnalyzeResponse:
    result = financial_agent.invoke(
        {
            "goal": request.goal,
            "raw_messages": request.raw_messages,
            "memory_context": load_recent_runs(),
        }
    )
    save_run(request.goal, result["summary"], result["recommendation"])
    updated_memory = {
        **result["memory"],
        "recent_runs": load_recent_runs(),
    }
    return AnalyzeResponse(
        parsed_transactions=result["parsed_transactions"],
        summary=result["summary"],
        recommendation=result["recommendation"],
        reasoning_log=result["reasoning_log"],
        memory=updated_memory,
        guardrails=result["guardrails"],
    )

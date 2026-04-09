from pydantic import BaseModel, Field


class AnalyzeRequest(BaseModel):
    goal: str = Field(..., min_length=1)
    raw_messages: list[str] = Field(default_factory=list)


class Transaction(BaseModel):
    raw: str
    type: str
    amount: float
    source: str | None = None
    category: str | None = None
    suspicious: bool = False


class ReasoningStep(BaseModel):
    step: str
    detail: str


class AnalyzeResponse(BaseModel):
    parsed_transactions: list[Transaction]
    summary: dict
    recommendation: dict
    reasoning_log: list[ReasoningStep]
    memory: dict
    guardrails: dict

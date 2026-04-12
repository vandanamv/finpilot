from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


EntryType = Literal["credit", "debit"]
SupportedCurrency = Literal["SGD"]


class AnalyzeRequest(BaseModel):
    scenario_id: str = Field(..., min_length=1)
    goal: str = Field(..., min_length=1)
    user_query: str = Field(..., min_length=1)
    raw_messages: list[str] = Field(default_factory=list)
    persist_run: bool = True


class Transaction(BaseModel):
    raw: str
    type: EntryType
    amount: float
    currency: SupportedCurrency
    source: str | None = None
    category: str | None = None
    suspicious: bool = False
    origin: str = "scenario"


class ReasoningStep(BaseModel):
    step: str
    detail: str


class ManualTransactionCreate(BaseModel):
    entry_type: EntryType
    amount: float = Field(..., gt=0)
    currency: SupportedCurrency | None = None
    note: str = ""
    origin: str | None = None
    metadata: dict[str, Any] | None = None


class ManualTransactionUpdate(BaseModel):
    entry_type: EntryType | None = None
    amount: float | None = Field(default=None, gt=0)
    currency: SupportedCurrency | None = None
    note: str | None = None
    origin: str | None = None
    metadata: dict[str, Any] | None = None


class ManualTransactionRecord(BaseModel):
    id: int
    scenario_id: str
    entry_type: EntryType
    amount: float
    currency: SupportedCurrency
    note: str
    origin: str | None = None
    metadata: dict[str, Any] | None = None
    created_at: str
    updated_at: str


class ScenarioDefinition(BaseModel):
    id: str
    name: str
    role: str
    city: str
    objective: str
    story_hook: str
    goal: str
    goal_presets: list[str]
    tags: list[str]
    currency: SupportedCurrency


class AnalyzeResponse(BaseModel):
    scenario_id: str
    currency: SupportedCurrency
    cash_on_hand: float
    parsed_transactions: list[Transaction]
    summary: dict[str, Any]
    recommendation: dict[str, Any]
    reasoning_log: list[ReasoningStep]
    memory: dict[str, Any]
    guardrails: dict[str, Any]
    operation_result: dict[str, Any] | None = None
    needs_confirmation: dict[str, Any] | None = None
    manual_transactions: list[ManualTransactionRecord]

from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from typing import Any

from ...core.schemas import ManualTransactionCreate, ManualTransactionRecord, ManualTransactionUpdate
from ..scenarios.catalog import SCENARIOS, get_scenario_or_none


DB_PATH = Path(__file__).resolve().parents[3] / "pulse_memory_v2.db"


def build_seed_runs() -> list[dict[str, Any]]:
    seeds: list[dict[str, Any]] = []
    for scenario in SCENARIOS:
        currency = scenario["currency"]
        seeds.extend(
            [
                {
                    "scenario_id": scenario["id"],
                    "goal": scenario["goal"],
                    "currency": currency,
                    "total_income": 420,
                    "total_expenses": 265,
                    "savings_projection": 155,
                    "savings_gap": 1345,
                    "cash_on_hand": 155,
                    "daily_budget": 5,
                    "fraud_flag": 0,
                    "coach_summary": (
                        "Recent payouts were healthy, but transport pressure still limits savings momentum. "
                        "Keep daily variable spend tight to protect the target."
                    ),
                    "analysis_method": "deterministic",
                    "llm_used": 0,
                },
                {
                    "scenario_id": scenario["id"],
                    "goal": scenario["goal"],
                    "currency": currency,
                    "total_income": 510,
                    "total_expenses": 401,
                    "savings_projection": 109,
                    "savings_gap": 1391,
                    "cash_on_hand": 109,
                    "daily_budget": 4,
                    "fraud_flag": 1 if scenario["id"] == "fraud-alert" else 0,
                    "coach_summary": (
                        "Cashflow is positive but essentials are compressing the buffer. Preserve essentials first and "
                        "redirect larger credit days into savings."
                    ),
                    "analysis_method": "deterministic",
                    "llm_used": 0,
                },
            ]
        )
    return seeds


SEEDED_RUNS = build_seed_runs()


def get_connection() -> sqlite3.Connection:
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def table_exists(connection: sqlite3.Connection, table_name: str) -> bool:
    row = connection.execute(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
        (table_name,),
    ).fetchone()
    return row is not None


def column_names(connection: sqlite3.Connection, table_name: str) -> set[str]:
    rows = connection.execute(f"PRAGMA table_info({table_name})").fetchall()
    return {row["name"] for row in rows}


def migrate_runs_table(connection: sqlite3.Connection) -> None:
    connection.execute(
        """
        CREATE TABLE IF NOT EXISTS runs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scenario_id TEXT NOT NULL,
            goal TEXT NOT NULL,
            currency TEXT NOT NULL,
            total_income REAL NOT NULL,
            total_expenses REAL NOT NULL,
            savings_projection REAL NOT NULL,
            savings_gap REAL NOT NULL DEFAULT 0,
            cash_on_hand REAL NOT NULL DEFAULT 0,
            daily_budget REAL NOT NULL,
            fraud_flag INTEGER NOT NULL,
            coach_summary TEXT NOT NULL,
            analysis_method TEXT NOT NULL DEFAULT 'deterministic',
            llm_used INTEGER NOT NULL DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
        """
    )

    existing_columns = column_names(connection, "runs")
    required_columns = {
        "currency": "TEXT NOT NULL DEFAULT 'SGD'",
        "savings_gap": "REAL NOT NULL DEFAULT 0",
        "cash_on_hand": "REAL NOT NULL DEFAULT 0",
        "analysis_method": "TEXT NOT NULL DEFAULT 'deterministic'",
        "llm_used": "INTEGER NOT NULL DEFAULT 0",
    }

    for name, definition in required_columns.items():
        if name not in existing_columns:
            connection.execute(f"ALTER TABLE runs ADD COLUMN {name} {definition}")

    for scenario in SCENARIOS:
        connection.execute(
            """
            UPDATE runs
            SET currency = ?
            WHERE scenario_id = ? AND (currency IS NULL OR currency = '')
            """,
            (scenario["currency"], scenario["id"]),
        )


def create_manual_transactions_table(connection: sqlite3.Connection) -> None:
    connection.execute(
        """
        CREATE TABLE IF NOT EXISTS manual_transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scenario_id TEXT NOT NULL,
            entry_type TEXT NOT NULL,
            amount REAL NOT NULL,
            currency TEXT NOT NULL,
            note TEXT NOT NULL DEFAULT '',
            origin TEXT,
            metadata_json TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
        """
    )


def seed_runs(connection: sqlite3.Connection) -> None:
    for scenario in SCENARIOS:
        existing = connection.execute(
            "SELECT COUNT(*) AS count FROM runs WHERE scenario_id = ?",
            (scenario["id"],),
        ).fetchone()["count"]
        if existing:
            continue
        rows = [seed for seed in SEEDED_RUNS if seed["scenario_id"] == scenario["id"]]
        connection.executemany(
            """
            INSERT INTO runs (
                scenario_id, goal, currency, total_income, total_expenses, savings_projection,
                savings_gap, cash_on_hand, daily_budget, fraud_flag, coach_summary, analysis_method, llm_used
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (
                    row["scenario_id"],
                    row["goal"],
                    row["currency"],
                    row["total_income"],
                    row["total_expenses"],
                    row["savings_projection"],
                    row["savings_gap"],
                    row["cash_on_hand"],
                    row["daily_budget"],
                    row["fraud_flag"],
                    row["coach_summary"],
                    row["analysis_method"],
                    row["llm_used"],
                )
                for row in rows
            ],
        )


def init_db() -> None:
    with get_connection() as connection:
        migrate_runs_table(connection)
        create_manual_transactions_table(connection)
        seed_runs(connection)
        connection.commit()


def save_run(scenario_id: str, goal: str, currency: str, summary: dict, recommendation: dict, guardrails: dict) -> None:
    coach_summary = recommendation.get("coach_summary") or ""
    with get_connection() as connection:
        connection.execute(
            """
            INSERT INTO runs (
                scenario_id, goal, currency, total_income, total_expenses, savings_projection,
                savings_gap, cash_on_hand, daily_budget, fraud_flag, coach_summary, analysis_method, llm_used
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                scenario_id,
                goal,
                currency,
                summary.get("total_income", 0),
                summary.get("total_expenses", 0),
                summary.get("savings_projection", 0),
                summary.get("savings_gap", 0),
                summary.get("cash_on_hand", 0),
                recommendation.get("daily_budget", 0),
                1 if recommendation.get("fraud_alert") else 0,
                coach_summary,
                guardrails.get("analysis_method", "deterministic"),
                1 if guardrails.get("llm_used") else 0,
            ),
        )
        connection.commit()


def load_recent_runs(scenario_id: str, limit: int = 5) -> list[dict]:
    with get_connection() as connection:
        rows = connection.execute(
            """
            SELECT scenario_id, goal, currency, total_income, total_expenses, savings_projection,
                   savings_gap, cash_on_hand, daily_budget, fraud_flag, coach_summary,
                   analysis_method, llm_used, created_at
            FROM runs
            WHERE scenario_id = ?
            ORDER BY id DESC
            LIMIT ?
            """,
            (scenario_id, limit),
        ).fetchall()

    return [
        {
            "scenario_id": row["scenario_id"],
            "goal": row["goal"],
            "currency": row["currency"],
            "total_income": row["total_income"],
            "total_expenses": row["total_expenses"],
            "savings_projection": row["savings_projection"],
            "savings_gap": row["savings_gap"],
            "cash_on_hand": row["cash_on_hand"],
            "daily_budget": row["daily_budget"],
            "fraud_flag": bool(row["fraud_flag"]),
            "coach_summary": row["coach_summary"],
            "analysis_method": row["analysis_method"],
            "llm_used": bool(row["llm_used"]),
            "created_at": row["created_at"],
        }
        for row in rows
    ]


def manual_transaction_from_row(row: sqlite3.Row) -> ManualTransactionRecord:
    return ManualTransactionRecord(
        id=row["id"],
        scenario_id=row["scenario_id"],
        entry_type=row["entry_type"],
        amount=row["amount"],
        currency=row["currency"],
        note=row["note"] or "",
        origin=row["origin"],
        metadata=json.loads(row["metadata_json"]) if row["metadata_json"] else None,
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


def list_manual_transactions(scenario_id: str) -> list[ManualTransactionRecord]:
    with get_connection() as connection:
        rows = connection.execute(
            """
            SELECT id, scenario_id, entry_type, amount, currency, note, origin, metadata_json, created_at, updated_at
            FROM manual_transactions
            WHERE scenario_id = ?
            ORDER BY id DESC
            """,
            (scenario_id,),
        ).fetchall()
    return [manual_transaction_from_row(row) for row in rows]


def get_manual_transaction(scenario_id: str, transaction_id: int) -> ManualTransactionRecord | None:
    with get_connection() as connection:
        row = connection.execute(
            """
            SELECT id, scenario_id, entry_type, amount, currency, note, origin, metadata_json, created_at, updated_at
            FROM manual_transactions
            WHERE id = ? AND scenario_id = ?
            """,
            (transaction_id, scenario_id),
        ).fetchone()
    return manual_transaction_from_row(row) if row is not None else None


def create_manual_transaction(scenario_id: str, payload: ManualTransactionCreate) -> ManualTransactionRecord:
    scenario = get_scenario_or_none(scenario_id)
    if scenario is None:
        raise ValueError("Unknown scenario")
    currency = payload.currency or scenario["currency"]
    if currency != scenario["currency"]:
        raise ValueError(f"Scenario {scenario_id} only supports {scenario['currency']} entries.")

    with get_connection() as connection:
        cursor = connection.execute(
            """
            INSERT INTO manual_transactions (scenario_id, entry_type, amount, currency, note, origin, metadata_json)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                scenario_id,
                payload.entry_type,
                payload.amount,
                currency,
                payload.note.strip(),
                payload.origin,
                json.dumps(payload.metadata) if payload.metadata is not None else None,
            ),
        )
        row = connection.execute(
            """
            SELECT id, scenario_id, entry_type, amount, currency, note, origin, metadata_json, created_at, updated_at
            FROM manual_transactions
            WHERE id = ?
            """,
            (cursor.lastrowid,),
        ).fetchone()
        connection.commit()
    return manual_transaction_from_row(row)


def update_manual_transaction(scenario_id: str, transaction_id: int, payload: ManualTransactionUpdate) -> ManualTransactionRecord | None:
    current = get_manual_transaction(scenario_id, transaction_id)
    if current is None:
        return None
    scenario = get_scenario_or_none(scenario_id)
    assert scenario is not None

    entry_type = payload.entry_type or current.entry_type
    amount = payload.amount if payload.amount is not None else current.amount
    currency = payload.currency or current.currency
    if currency != scenario["currency"]:
        raise ValueError(f"Scenario {scenario_id} only supports {scenario['currency']} entries.")
    note = current.note if payload.note is None else payload.note.strip()
    origin = current.origin if payload.origin is None else payload.origin
    metadata = current.metadata if payload.metadata is None else payload.metadata

    with get_connection() as connection:
        connection.execute(
            """
            UPDATE manual_transactions
            SET entry_type = ?, amount = ?, currency = ?, note = ?, origin = ?, metadata_json = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ? AND scenario_id = ?
            """,
            (
                entry_type,
                amount,
                currency,
                note,
                origin,
                json.dumps(metadata) if metadata is not None else None,
                transaction_id,
                scenario_id,
            ),
        )
        row = connection.execute(
            """
            SELECT id, scenario_id, entry_type, amount, currency, note, origin, metadata_json, created_at, updated_at
            FROM manual_transactions
            WHERE id = ? AND scenario_id = ?
            """,
            (transaction_id, scenario_id),
        ).fetchone()
        connection.commit()
    return manual_transaction_from_row(row) if row is not None else None


def delete_manual_transaction(scenario_id: str, transaction_id: int) -> bool:
    with get_connection() as connection:
        cursor = connection.execute(
            "DELETE FROM manual_transactions WHERE id = ? AND scenario_id = ?",
            (transaction_id, scenario_id),
        )
        connection.commit()
    return cursor.rowcount > 0


def get_cash_on_hand(scenario_id: str) -> float:
    entries = list_manual_transactions(scenario_id)
    return round(sum(entry.amount if entry.entry_type == "credit" else -entry.amount for entry in entries), 2)

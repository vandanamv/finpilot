from __future__ import annotations

import json
import sqlite3
from pathlib import Path


DB_PATH = Path(__file__).resolve().parent.parent / "pulse_memory.db"


def get_connection() -> sqlite3.Connection:
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def init_db() -> None:
    with get_connection() as connection:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS runs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                goal TEXT NOT NULL,
                total_income REAL NOT NULL,
                total_expenses REAL NOT NULL,
                savings_projection REAL NOT NULL,
                daily_budget REAL NOT NULL,
                fraud_flag INTEGER NOT NULL,
                coach_summary TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
            """
        )


def save_run(goal: str, summary: dict, recommendation: dict) -> None:
    coach_summary = recommendation.get("coach_summary") or ""
    with get_connection() as connection:
        connection.execute(
            """
            INSERT INTO runs (
                goal, total_income, total_expenses, savings_projection,
                daily_budget, fraud_flag, coach_summary
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                goal,
                summary.get("total_income", 0),
                summary.get("total_expenses", 0),
                summary.get("savings_projection", 0),
                recommendation.get("daily_budget", 0),
                1 if recommendation.get("fraud_alert") else 0,
                coach_summary,
            ),
        )


def load_recent_runs(limit: int = 5) -> list[dict]:
    with get_connection() as connection:
        rows = connection.execute(
            """
            SELECT goal, total_income, total_expenses, savings_projection,
                   daily_budget, fraud_flag, coach_summary, created_at
            FROM runs
            ORDER BY id DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()

    return [
        {
            "goal": row["goal"],
            "total_income": row["total_income"],
            "total_expenses": row["total_expenses"],
            "savings_projection": row["savings_projection"],
            "daily_budget": row["daily_budget"],
            "fraud_flag": bool(row["fraud_flag"]),
            "coach_summary": row["coach_summary"],
            "created_at": row["created_at"],
        }
        for row in rows
    ]

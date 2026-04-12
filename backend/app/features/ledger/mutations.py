from __future__ import annotations

import re
from typing import Any


AMOUNT_PATTERN = re.compile(r"(?:(?:sgd|s\$)\s*)?([\d,]+(?:\.\d+)?)", re.IGNORECASE)
CLAUSE_SPLIT_PATTERN = re.compile(r",|\band\b", re.IGNORECASE)
CREDIT_HINTS = ("add", "added", "have", "got", "receive", "received", "earn", "earned", "credit", "credited")
DEBIT_HINTS = ("spend", "spent", "pay", "paid", "use", "used", "bought", "purchase")
QUESTION_HINTS = ("what if", "should i", "can i", "could i", "am i", "on track", "?")
STOPWORDS = {"i", "ive", "i've", "today", "yesterday", "cash", "on", "for", "to", "from", "my", "the", "a", "an", "of", "it"}
LEADING_NOTE_WORDS = {"have", "had", "got", "received", "receive", "spent", "spend", "paid", "pay", "added", "add", "earned", "earn", "credited", "credit"}


def parse_ledger_mutations(user_query: str) -> dict[str, Any]:
    query = user_query.strip()
    lowered = query.lower()

    if not query or any(hint in lowered for hint in QUESTION_HINTS):
        return {"kind": "none", "entries": []}

    if re.fullmatch(r"[\d,]+(?:\.\d+)?", lowered):
        amount = float(lowered.replace(",", ""))
        return {
            "kind": "clarify",
            "entries": [],
            "question": f"Should I record {amount:,.0f} as income or as an expense?",
            "options": [
                f"Record SGD {amount:,.0f} as income",
                f"Record SGD {amount:,.0f} as expense",
                "Do not change the ledger",
            ],
        }

    entries: list[dict[str, Any]] = []
    ambiguous_clauses: list[str] = []
    for clause in extract_clauses(query):
        parsed = parse_clause(clause)
        if parsed["kind"] == "entry":
            entries.append(parsed["entry"])
        elif parsed["kind"] == "ambiguous":
            ambiguous_clauses.append(parsed["clause"])

    if entries:
        return {"kind": "mutation", "entries": entries}
    if ambiguous_clauses:
        return {
            "kind": "clarify",
            "entries": [],
            "question": f"I found an amount in \"{ambiguous_clauses[0]}\" but I could not tell whether it was income or an expense.",
            "options": ["Record it as income", "Record it as expense", "Do not change the ledger"],
        }
    return {"kind": "none", "entries": []}


def extract_clauses(query: str) -> list[str]:
    return [clause.strip(" .") for clause in CLAUSE_SPLIT_PATTERN.split(query) if clause.strip(" .")]


def parse_clause(clause: str) -> dict[str, Any]:
    lower_clause = clause.lower()
    amount_match = AMOUNT_PATTERN.search(clause)
    if not amount_match:
        return {"kind": "none"}

    amount = float(amount_match.group(1).replace(",", ""))
    entry_type = infer_entry_type(lower_clause)
    if entry_type is None:
        return {"kind": "ambiguous", "clause": clause.strip()}

    return {
        "kind": "entry",
        "entry": {
            "entry_type": entry_type,
            "amount": amount,
            "note": build_note(clause, amount_match, entry_type),
            "origin": "chat_command",
        },
    }


def infer_entry_type(lower_clause: str) -> str | None:
    if any(word in lower_clause for word in CREDIT_HINTS):
        return "credit"
    if any(word in lower_clause for word in DEBIT_HINTS):
        return "debit"
    return None


def build_note(clause: str, amount_match: re.Match[str], entry_type: str) -> str:
    remainder = clause[: amount_match.start()] + clause[amount_match.end() :]
    normalized = re.sub(r"\s+", " ", remainder).strip(" .")
    if not normalized:
        return "cash on hand" if entry_type == "credit" else "manual expense"

    tokens = [token for token in re.split(r"\s+", normalized) if token.lower() not in STOPWORDS]
    while tokens and tokens[0].lower() in LEADING_NOTE_WORDS:
        tokens.pop(0)
    cleaned = " ".join(tokens).strip()
    if cleaned.lower().startswith("on "):
        cleaned = cleaned[3:]
    if cleaned.lower().startswith("for "):
        cleaned = cleaned[4:]
    return cleaned or ("cash on hand" if entry_type == "credit" else "manual expense")


def summarize_mutation_entries(entries: list[dict[str, Any]], currency: str) -> str:
    if not entries:
        return ""
    pieces = [
        f"{'income' if entry['entry_type'] == 'credit' else 'expense'} {currency} {entry['amount']:,.0f}"
        + (f" for {entry['note']}" if entry.get("note") else "")
        for entry in entries
    ]
    if len(pieces) == 1:
        return f"Recorded {pieces[0]}."
    return f"Recorded {len(entries)} ledger updates: " + "; ".join(pieces) + "."

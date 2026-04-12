# Sample Reasoning Log

## Purpose

This document shows a submission-ready example of how Pulse reasons through a user goal using mock financial data, deterministic analysis, memory context, and guardrails.

## Scenario

Persona: Farid the Rider  
Goal: Save SGD 1,500 in 30 days without missing fuel or rent payments.  
User question: Am I on track to hit my savings goal this month?

## Input Snapshot

- SGD 58 credited from breakfast-hour GrabFood deliveries
- SGD 62 credited from GrabFood deliveries
- SGD 12 spent on mobile data top-up
- SGD 18 spent on fuel
- SGD 14 spent on food
- SGD 86 credited from GrabExpress
- SGD 11 spent on parking
- SGD 9 spent on tea and snacks
- SGD 64 credited from lunch-hour batch deliveries
- SGD 71 credited from weekend incentives
- Manual ledger update: SGD 25 spent on emergency bike repair

## Reasoning Trace

1. Step 1: Parsed the raw scenario feed and manual ledger updates into structured credit and debit transactions.
2. Step 2: Classified debit events into categories such as fuel, food, maintenance, utilities, and other operational spend.
3. Step 3: Aggregated total income, total expenses, burn rate, cash on hand, and projected savings.
4. Step 4: Compared the projected savings against the active goal to measure the savings gap.
5. Step 5: Evaluated which expense categories were exerting the most pressure on the goal trajectory.
6. Step 6: Measured income variability across recent credit events to understand volatility risk.
7. Step 7: Checked for suspicious transactions or abnormal patterns before deciding whether to stay in coaching mode or switch to recovery mode.
8. Step 8: Loaded recent run history from SQLite to add memory context and compare current momentum against earlier projections.
9. Step 9: Generated practical recommendations including daily budget guidance, a weekly insight, and a savings plan.
10. Step 10: Attached confidence and guardrail metadata, then produced the final coach summary for the user interface.

## Sample Agent Output

- Projected savings: Positive, but still below the active goal target.
- Daily budget: Tighten flexible spend to preserve more of each payout day.
- Weekly insight: Fuel and rider-related operating costs are the main controllable pressure in this scenario.
- Savings plan: Move a fixed amount from larger credit days into savings before discretionary spending begins.
- Fraud state: No suspicious merchant or abnormal spike was strong enough to trigger recovery mode in this run.

## What The Agent Demonstrated

- Goal-driven reasoning instead of simple transaction display
- Structured financial analysis grounded in deterministic logic
- Memory-aware comparison using prior runs stored in SQLite
- Fraud-aware routing that can override normal optimization when risk is high
- Explainable outputs that show how the recommendation was produced

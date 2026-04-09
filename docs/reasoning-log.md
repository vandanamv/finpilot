# Sample Reasoning Log

## Scenario

Persona: Arjun the Rider  
Goal: Save Rs 10,000 in 30 days without missing fuel or rent payments.

## Input Snapshot

- Rs 500 credited from Uber
- Rs 120 spent on fuel
- Rs 250 spent on food delivery
- Rs 800 credited from Grab rides
- Rs 95 spent on tea and snacks
- Rs 400 spent on vehicle maintenance
- Rs 650 credited from Gojek
- Rs 180 spent on fuel
- Rs 300 spent on groceries
- Rs 1,200 credited from weekend incentives

## Agent Reasoning Trace

1. Step 1: Parsed 10 raw notifications into structured credit and debit transactions.
2. Step 2: Classified debit events into fuel, food, groceries, and maintenance categories.
3. Step 3: Calculated total income of Rs 3,150 and total expenses of Rs 1,345.
4. Step 4: Estimated burn rate, savings projection, and income variability from the structured transaction stream.
5. Step 5: Identified fuel and vehicle-related spend as the main controllable pressure on the 30-day savings goal.
6. Step 6: Compared current projected savings against the Rs 10,000 target and detected a shortfall risk.
7. Step 7: Generated a tighter daily budget and a savings plan that redirects future credits toward the goal.
8. Step 8: Checked for suspicious merchants and abnormal transaction spikes before finalizing the recommendation.
9. Step 9: Attached guardrails, confidence, and memory context from recent runs to explain the recommendation.
10. Step 10: Produced a final coach summary describing the most important action for the user.

## Sample Agent Output

- Daily budget: Reduce flexible daily spend to protect the savings target.
- Weekly insight: Fuel and related transport spend are rising faster than food or grocery spend.
- Savings plan: Redirect a fixed share of large payout days into savings before discretionary spend happens.
- Fraud state: No suspicious merchant detected in this run.

## Why This Matters

This log shows that Pulse is not just calculating totals. It is:

- understanding user intent
- analyzing structured financial behavior
- checking fraud risk
- adapting recommendations to goal pressure
- explaining its decision path in a submission-ready way

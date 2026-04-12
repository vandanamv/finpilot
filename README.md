
# Pulse: Grab x GXS Financial Wellness Agent

## One-Line Pitch

An AI agent that understands income patterns, predicts financial risk, and actively guides gig workers toward stability instead of just tracking transactions.

## The Problem

Gig workers often deal with irregular income, fragmented expense signals, and sudden financial shocks. Most consumer finance products show historical transactions, but they do not proactively help users understand whether they are on track, which expense category is creating the most pressure, or when suspicious activity should interrupt a normal savings plan.

This is especially important for underserved segments like drivers, riders, and delivery partners who need timely, personalized, and explainable guidance rather than passive reporting.

## The Solution

Pulse is a customer-facing financial wellness and fraud-mitigation agent for gig economy workers. It ingests mock SMS and transaction-style alerts, converts them into structured financial events, reasons over income variability and spending pressure, checks for suspicious activity, and generates personalized next-step guidance tied to a user goal.

The prototype is designed to demonstrate an agentic system:

- it accepts a high-level goal
- it executes a multi-step reasoning flow
- it uses tool-style nodes to parse, analyze, and route decisions
- it explains why each recommendation was made
- it adapts when a new event or fraud signal appears

## Core Capabilities

1. Smart Data Ingestion  
The backend parses raw messages such as `SGD 58 credited from GrabFood deliveries` into structured transactions.

2. Financial Understanding Engine  
The agent computes income variability, expense categories, burn rate, savings projection, and gap to goal.

3. Personalized Coaching  
The system returns a daily budget, weekly insight, savings plan, and action steps tied to the user's current objective.

4. Fraud Mitigation  
The backend flags suspicious merchants and abnormal spend spikes, then routes into a recovery-first flow when needed.

5. Goal-Based Behavior  
The agent adjusts coaching against prompts such as `Save SGD 1,500 in 30 days without missing fuel or rent payments`.

6. Explainable Reasoning  
Each run produces a reasoning log that shows how the agent moved from raw inputs to structured recommendations.

## Deliverables Coverage

- Functional Prototype: A web demo with scenario switching, live inputs, goal editing, twist injection, coaching output, fraud routing, reasoning log, and run history. It accepts a high-level goal and executes a multi-step reasoning flow to produce the next action.
- Agent Logic & Architecture Diagram: [docs/architecture.mmd](docs/architecture.mmd), showing the brain, tools, and memory layers.
- Reasoning Log: [docs/reasoning-log.md](docs/reasoning-log.md), showing how the agent moved step by step from raw data to a recommendation.
- README Documentation: This file covers the problem, toolkit, assumptions, guardrails, boundaries, demo flow, and beneficiary segments.

## Agent Architecture

```mermaid
flowchart LR
    U[User Query / High-Level Goal]
    S[Scenario Persona + Mock Messages]
    T[Manual Ledger Updates / Twist Injection]

    subgraph Brain["Brain: LangGraph Reasoning Engine"]
        B1[Parse Messages Node]
        B2[Load Memory Context Node]
        B3[Analyze Finances Node]
        B4[Fraud Detection Node]
        D{Fraud risk detected?}
        B5[Generate Coaching Node]
        B6[Generate Recovery Plan Node]
        B7[Generate Coach Summary Node]
        B8[Attach Guardrails + Confidence]
    end

    subgraph Tools["Tools: Deterministic Financial Logic + Services"]
        T1[Transaction Parser]
        T2[Expense Classifier]
        T3[Cashflow / Burn Rate Analyzer]
        T4[Savings Goal Evaluator]
        T5[Fraud Signal Detector]
        T6[Recommendation Builder]
        T7[Optional OpenRouter Summary]
    end

    subgraph Memory["Memory / State"]
        M1[SQLite Recent Runs]
        M2[SQLite Manual Transactions]
        M3[Scenario State]
    end

    subgraph Outputs["Outputs"]
        O1[Projected Savings]
        O2[Daily Budget]
        O3[Weekly Insight]
        O4[Savings Plan]
        O5[Fraud Alert / Recovery Steps]
        O6[Reasoning Log]
        O7[Guardrails + Confidence]
    end

    U --> B1
    S --> B1
    T --> B1

    B1 --> T1
    T1 --> T2
    T2 --> B2
    B2 --> M1
    B2 --> M2
    B2 --> M3
    M1 --> B3
    M2 --> B3
    M3 --> B3

    B3 --> T3
    B3 --> T4
    T3 --> B4
    T4 --> B4
    B4 --> T5
    T5 --> D

    D -->|No| B5
    D -->|Yes| B6
    B5 --> T6
    B6 --> T6
    T6 --> B7
    B7 --> T7
    T7 --> B8

    B8 --> O1
    B8 --> O2
    B8 --> O3
    B8 --> O4
    B8 --> O5
    B8 --> O6
    B8 --> O7
```

### Brain

- LangGraph orchestrates the reasoning workflow
- an optional OpenRouter-served LLM node generates a natural-language coach summary
- deterministic financial logic remains the source of truth for calculations

### Tools

The backend uses tool-style functions for:

- transaction parsing
- expense classification
- budget and burn-rate calculation
- savings-goal analysis
- fraud signal detection
- recommendation and action-step generation

### Memory

- recent runs are stored in SQLite
- the agent uses recent run history to provide memory hints and compare savings momentum

## Agent Flow

```text
User Data -> Parser -> Categorizer -> Analyzer -> Fraud Check -> Route -> Recommendations
```

Normal route:

```text
parse_messages -> load_memory_context -> analyze_finances -> fraud_detection -> generate_coaching -> generate_coach_summary -> attach_guardrails
```

Fraud route:

```text
parse_messages -> load_memory_context -> analyze_finances -> fraud_detection -> generate_recovery_plan -> generate_coach_summary -> attach_guardrails
```

## Tech Stack

- Frontend: React + Tailwind CSS + Vite
- Backend: FastAPI
- Agent orchestration: LangGraph
- LLM summary node: OpenRouter via OpenAI-compatible SDK
- Persistence: SQLite
- Optional future extension: scikit-learn for stronger fraud scoring

## The Agent's Toolkit

- Brain: LangGraph orchestrates the reasoning flow, routing between normal coaching and fraud-sensitive recovery paths.
- Tools: Parser, expense classifier, financial analyzer, fraud detector, recommendation generator, and SQLite-backed ledger/history access.
- Memory: SQLite stores recent runs and ledger state so the agent can compare current output with prior runs and surface momentum hints.
- Interface: React + Vite powers the interactive demo for testing goals, inputs, and scenario twists in a self-contained environment.

## Boundaries & Assumptions

- All data is mock data only
- No live Grab or GXS APIs are used
- The prototype runs locally in a self-contained environment
- The system is advisory only and does not execute real financial actions
- Fraud detection is intentionally conservative for demo clarity
- The submission prioritizes the agent's reasoning utility over pixel-perfect UI

## Guardrails

- Rule-based validation is used for parsing and calculations
- Core financial outputs are grounded in structured transaction data
- The LLM is limited to summary generation, not numerical calculation
- The system never transfers money, blocks accounts, or contacts real users
- Fraud alerts require human confirmation
- A deterministic fallback remains available even without LLM credentials

## Who Benefits And How

1. Customers and end users  
They receive proactive, personalized financial guidance instead of passive transaction history. The agent helps answer practical questions like whether they are on track for a goal, which spending category is creating pressure, and when fraud risk should override normal optimization.

2. Underserved segments such as gig economy workers  
They benefit from guidance built around irregular income, fragmented expense signals, and sudden shocks. Pulse is designed for riders, drivers, and delivery partners whose financial reality is often poorly served by standard banking flows.

3. Financial service providers and innovators  
They can use this pattern to build differentiated GenAI financial products that combine explainability, utility, and risk-aware recommendations, opening room for new segments and stronger customer engagement.

## Demo Flow

1. Pick a gig worker persona
2. Show the raw message feed and the savings goal
3. Run the agent and highlight the reasoning log
4. Show the personalized coaching output
5. Inject a twist such as a fuel spike or suspicious merchant
6. Show the automatic rerun, route change, and updated guidance

## Project Structure

- [frontend](frontend): React dashboard
- [frontend/src/features/agent](frontend/src/features/agent): Main agent UI feature, styles, and demo data
- [frontend/src/shared/finance.js](frontend/src/shared/finance.js): Shared currency and goal utilities
- [backend/app/main.py](backend/app/main.py): FastAPI entrypoint
- [backend/app/core](backend/app/core): Shared request and response schemas
- [backend/app/features/analysis](backend/app/features/analysis): Parsing, financial analysis, LangGraph flow, and optional LLM summary generation
- [backend/app/features/ledger](backend/app/features/ledger): SQLite persistence and ledger mutation handling
- [backend/app/features/scenarios](backend/app/features/scenarios): Scenario catalog and persona definitions
- [backend/mock_data/agent_sample_messages.txt](backend/mock_data/agent_sample_messages.txt): Demo input stream
- [docs/architecture.mmd](docs/architecture.mmd): Submission architecture diagram
- [docs/reasoning-log.md](docs/reasoning-log.md): Submission-ready reasoning log

## Local Run

Frontend:

```bash
cd frontend
npm install
npm run dev
```

Backend:

```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Optional OpenRouter setup:

```bash
copy .env.example .env
```

Then configure `backend/.env`:

```env
OPENROUTER_API_KEY=your_api_key
OPENROUTER_SUMMARY_MODEL=openai/gpt-4.1-mini
OPENROUTER_SITE_URL=http://localhost:8000
OPENROUTER_APP_NAME=Pulse Financial Wellness Agent
```

The backend seeds a small set of sample historical runs on first startup so the memory comparison and trend hints are visible immediately.

## Why This Stands Out

- It addresses a real financial inclusion problem for gig workers
- It combines financial coaching and fraud mitigation in one agent experience
- It demonstrates reasoning, routing, explainability, and guardrails
- It is easy to demo with dynamic scenario changes
- It is fully aligned with the hackathon constraints


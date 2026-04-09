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
The backend parses raw messages such as `Rs 500 credited from Uber` into structured transactions.

2. Financial Understanding Engine  
The agent computes income variability, expense categories, burn rate, savings projection, and gap to goal.

3. Personalized Coaching  
The system returns a daily budget, weekly insight, savings plan, and action steps tied to the user’s current objective.

4. Fraud Mitigation  
The backend flags suspicious merchants and abnormal spend spikes, then routes into a recovery-first flow when needed.

5. Goal-Based Behavior  
The agent adjusts coaching against prompts such as `Save Rs 10,000 in 30 days without missing fuel or rent payments`.

6. Explainable Reasoning  
Each run produces a reasoning log that shows how the agent moved from raw inputs to structured recommendations.

## Deliverables Coverage

- Functional Prototype: Web dashboard with scenario switching, live inputs, goal editing, twist injection, coaching output, fraud routing, reasoning log, and run history
- Agent Logic & Architecture Diagram: [docs/architecture.mmd](/c:/Users/vinod/OneDrive/Desktop/Grab/docs/architecture.mmd)
- Reasoning Log: [docs/reasoning-log.md](/c:/Users/vinod/OneDrive/Desktop/Grab/docs/reasoning-log.md)
- README Documentation: This file covers the problem, toolkit, assumptions, guardrails, and demo flow

## Agent Architecture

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

## Assumptions

- All data is mock data only
- No live Grab or GXS APIs are used
- The prototype runs locally in a self-contained environment
- The system is advisory only and does not execute real financial actions
- Fraud detection is intentionally conservative for demo clarity

## Guardrails

- Rule-based validation is used for parsing and calculations
- Core financial outputs are grounded in structured transaction data
- The LLM is limited to summary generation, not numerical calculation
- The system never transfers money, blocks accounts, or contacts real users
- Fraud alerts require human confirmation
- A deterministic fallback remains available even without LLM credentials

## Demo Flow

1. Pick a gig worker persona
2. Show the raw message feed and the savings goal
3. Run the agent and highlight the reasoning log
4. Show the personalized coaching output
5. Inject a twist such as a fuel spike or suspicious merchant
6. Show the automatic rerun, route change, and updated guidance

## Project Structure

- [frontend](/c:/Users/vinod/OneDrive/Desktop/Grab/frontend): React dashboard
- [frontend/src/AgentApp.jsx](/c:/Users/vinod/OneDrive/Desktop/Grab/frontend/src/AgentApp.jsx): Main demo interface
- [backend/app/main.py](/c:/Users/vinod/OneDrive/Desktop/Grab/backend/app/main.py): FastAPI entrypoint
- [backend/app/graph.py](/c:/Users/vinod/OneDrive/Desktop/Grab/backend/app/graph.py): LangGraph workflow definition
- [backend/app/agent_services.py](/c:/Users/vinod/OneDrive/Desktop/Grab/backend/app/agent_services.py): Parser, analysis, and fraud logic
- [backend/app/openai_summary.py](/c:/Users/vinod/OneDrive/Desktop/Grab/backend/app/openai_summary.py): Optional OpenRouter-powered coach summary
- [backend/mock_data/agent_sample_messages.txt](/c:/Users/vinod/OneDrive/Desktop/Grab/backend/mock_data/agent_sample_messages.txt): Demo input stream
- [docs/architecture.mmd](/c:/Users/vinod/OneDrive/Desktop/Grab/docs/architecture.mmd): Submission architecture diagram
- [docs/reasoning-log.md](/c:/Users/vinod/OneDrive/Desktop/Grab/docs/reasoning-log.md): Submission-ready reasoning log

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

## Why This Stands Out

- It addresses a real financial inclusion problem for gig workers
- It combines financial coaching and fraud mitigation in one agent experience
- It demonstrates reasoning, routing, explainability, and guardrails
- It is easy to demo with dynamic scenario changes
- It is fully aligned with the hackathon constraints

import { useEffect, useMemo, useRef, useState } from "react";
import { liveTwists } from "./demoData";
import { buildTwistMessage, extractGoalDetails, formatCompactCurrency, formatCurrency } from "../../shared/finance";

const API_BASE = "http://127.0.0.1:8000/api";
const PROMPTS = {
  wellness: [
    "Am I on track to hit my savings goal this month?",
    "Which expense category is squeezing me the most?",
    "Give me a 30-day plan to close the gap to my target."
  ],
  fraud: [
    "Scan my transactions for anything suspicious.",
    "Explain the highest-risk transaction and what I should do.",
    "What is my recovery plan if this is fraud?"
  ]
};

const EMPTY_SCENARIO = {
  id: "loading",
  name: "Loading scenario",
  role: "Partner",
  city: "",
  objective: "",
  storyHook: "Loading scenario data...",
  goal: "Save SGD 1,500 in 30 days.",
  goalPresets: ["Save SGD 1,500 in 30 days."],
  currency: "SGD",
  tags: []
};

function mapScenario(raw) {
  return {
    id: raw.id,
    name: raw.name,
    role: raw.role,
    city: raw.city,
    objective: raw.objective,
    storyHook: raw.story_hook,
    goal: raw.goal,
    goalPresets: raw.goal_presets,
    currency: raw.currency,
    tags: raw.tags
  };
}

function buildFallbackResponse(scenario) {
  return {
    scenario_id: scenario.id,
    currency: scenario.currency,
    cash_on_hand: 0,
    parsed_transactions: [],
    summary: {
      currency: scenario.currency,
      goal_amount: extractGoalDetails(scenario.goal, scenario.currency).amount,
      total_income: 0,
      total_expenses: 0,
      burn_rate: 0,
      savings_projection: 0,
      savings_gap: 0,
      income_variability: 0,
      high_risk: false
    },
    recommendation: {
      expert_answer: "Pulse will answer finance questions after analysis.",
      coach_summary: "Pulse will generate a concise coaching summary after analysis.",
      weekly_insight: "Connect the backend to generate live financial guidance.",
      savings_plan: "Keep essentials protected, then redirect surplus income into the goal.",
      fraud_alert: null,
      action_steps: []
    },
    reasoning_log: [],
    operation_result: null,
    needs_confirmation: null,
    memory: { recent_runs: [], runs_available: 0, trend_hint: "No prior runs yet. This is the baseline analysis." },
    guardrails: { confidence_score: 0.58, confidence_label: "Medium", analysis_method: "deterministic", llm_used: false, deterministic_basis: [], guardrail_notes: [] },
    manual_transactions: []
  };
}

function initials(name) {
  return name.split(" ").slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

function txIcon(category) {
  const map = { credit: "$", fuel: "F", food: "M", groceries: "G", maintenance: "R", rent: "H", utilities: "U", other: "." };
  return map[category] || ".";
}

function txIconBg(category, suspicious) {
  if (suspicious) return "rgba(232,112,112,0.16)";
  if (category === "credit") return "rgba(126,203,140,0.15)";
  if (category === "fuel") return "rgba(112,197,232,0.12)";
  return "rgba(255,255,255,0.05)";
}

function mapRunHistory(runs = []) {
  return runs.map((run, index) => ({
    id: `${run.scenario_id}-${run.created_at}-${index}`,
    route: run.fraud_flag ? "fraud" : "wellness",
    time: run.created_at,
    goal: run.goal,
    savings_delta: formatCompactCurrency(run.savings_projection, run.currency),
    net_delta: formatCompactCurrency(run.cash_on_hand ?? run.savings_projection, run.currency),
    momentum: Math.max(18, Math.min(92, run.fraud_flag ? 42 : 76))
  }));
}

function buildExpenseBreakdown(transactions, currency) {
  const totals = new Map();
  transactions
    .filter((tx) => tx.type === "debit")
    .forEach((tx) => {
      const key = tx.category || "other";
      totals.set(key, (totals.get(key) || 0) + tx.amount);
    });

  return [...totals.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 5)
    .map(([category, amount], index) => ({
      id: `${category}-${index}`,
      category,
      amount,
      currency
    }));
}

function buildSummaryCards(data, currency) {
  return [
    {
      label: "Projected savings",
      value: formatCurrency(data.summary.savings_projection, currency),
      tone: data.summary.savings_gap > 0 ? "warn" : "good"
    },
    {
      label: "Daily budget",
      value: formatCurrency(data.recommendation.daily_budget, currency),
      tone: data.summary.high_risk ? "warn" : "neutral"
    },
    {
      label: "Largest expense",
      value: data.parsed_transactions?.filter((tx) => tx.type === "debit").sort((a, b) => b.amount - a.amount)[0]?.category || "n/a",
      tone: "neutral"
    }
  ];
}

function sentenceCase(value) {
  if (!value) return "";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function polarToCartesian(cx, cy, radius, angle) {
  const radians = ((angle - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(radians),
    y: cy + radius * Math.sin(radians)
  };
}

function describeArc(cx, cy, radius, startAngle, endAngle) {
  const start = polarToCartesian(cx, cy, radius, endAngle);
  const end = polarToCartesian(cx, cy, radius, startAngle);
  const largeArcFlag = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArcFlag} 0 ${end.x} ${end.y} Z`;
}

function EditIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 17.25V20h2.75L17.8 8.94l-2.75-2.75L4 17.25Z" />
      <path d="M19.21 7.04a1 1 0 0 0 0-1.41l-0.84-0.84a1 1 0 0 0-1.41 0l-0.79 0.79 2.75 2.75 0.79-0.79Z" />
    </svg>
  );
}

function DeleteIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 3h6l1 2h4v2H4V5h4l1-2Z" />
      <path d="M6 8h12l-1 11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L6 8Z" />
    </svg>
  );
}

function SpeakIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 9v6h4l5 4V5L9 9H5Z" />
      <path d="M17.5 8.5a1 1 0 0 1 1.41 0 4.95 4.95 0 0 1 0 7 1 1 0 0 1-1.41-1.41 2.95 2.95 0 0 0 0-4.18 1 1 0 0 1 0-1.41Z" />
    </svg>
  );
}

function PieChartIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M11 3a9 9 0 1 0 10 10h-8a2 2 0 0 1-2-2V3Z" />
      <path d="M13 3.05V11h7.95A9 9 0 0 0 13 3.05Z" />
    </svg>
  );
}

function AnimatedCurrency({ value, currency, className = "" }) {
  const [displayValue, setDisplayValue] = useState(value || 0);

  useEffect(() => {
    const startValue = displayValue;
    const endValue = value || 0;
    const startTime = performance.now();
    const duration = 650;
    let frame = 0;

    function tick(now) {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(startValue + (endValue - startValue) * eased);
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      }
    }

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <div className={className}>{formatCurrency(displayValue, currency)}</div>;
}

function answerPromptFromData(data, prompt, currency) {
  const lowerPrompt = prompt.toLowerCase();
  const transactions = data.parsed_transactions || [];
  const fuelTransactions = transactions.filter((tx) => tx.category === "fuel");
  const totalFuel = fuelTransactions.reduce((sum, tx) => sum + tx.amount, 0);
  const lastFuel = fuelTransactions.at(-1)?.amount || 0;
  const responses = [];

  if (/\bfuel\b/.test(lowerPrompt)) {
    responses.push(/\btoday('?s)?\b/.test(lowerPrompt)
      ? `Today's recorded fuel spend is ${formatCurrency(totalFuel, currency)} across ${fuelTransactions.length} fuel transaction${fuelTransactions.length === 1 ? "" : "s"}. The latest fuel charge in this scenario is ${formatCurrency(lastFuel, currency)}.`
      : `Fuel spend in the current transaction set is ${formatCurrency(totalFuel, currency)}. That category is one of the main pressures on the plan right now.`);
  }

  if (/\bbudget\b/.test(lowerPrompt)) {
    responses.push(`Your current daily budget is ${formatCurrency(data.recommendation.daily_budget, currency)}. It was set from ${formatCurrency(data.summary.total_income, currency)} in earnings and ${formatCurrency(data.summary.total_expenses, currency)} in expenses.`);
  }

  if (/\b(earnings|income|earned)\b/.test(lowerPrompt)) {
    responses.push(`Total earnings captured in this scenario are ${formatCurrency(data.summary.total_income, currency)}. After ${formatCurrency(data.summary.total_expenses, currency)} in expenses, projected savings are ${formatCurrency(data.summary.savings_projection, currency)}.`);
  }

  if (/\b(on track|track|goal|target)\b/.test(lowerPrompt)) {
    responses.push(data.summary.savings_gap > 0
      ? `You are not on track yet. Projected savings are ${formatCurrency(data.summary.savings_projection, currency)}, which is ${formatCurrency(data.summary.savings_gap, currency)} short of the active goal.`
      : `You are on track. Projected savings are ${formatCurrency(data.summary.savings_projection, currency)} against the active goal.`);
  }

  return responses.join(" ") || data.recommendation.expert_answer || data.recommendation.coach_summary || data.recommendation.weekly_insight;
}

function buildAgentMessage(data, prompt, currency) {
  if (data.needs_confirmation) {
    return {
      id: `${Date.now()}-assistant`,
      role: "assistant",
      response: data.needs_confirmation.question,
      reasoning: [],
      alerts: [],
      recommendations: [],
      summaryCards: [],
      expenseBreakdown: [],
      method: data.guardrails.analysis_method,
      methodCopy: "Waiting for confirmation before changing the ledger.",
      confirmOptions: data.needs_confirmation.options || []
    };
  }

  const baseResponse = data.recommendation.expert_answer || data.recommendation.coach_summary || answerPromptFromData(data, prompt, currency);
  return {
    id: `${Date.now()}-assistant`,
    role: "assistant",
    response: data.operation_result?.message ? `${data.operation_result.message} ${baseResponse}` : baseResponse,
    reasoning: (data.reasoning_log || []).map((entry, index) => ({ step: index + 1, tool: entry.step, input: prompt.length > 42 ? `${prompt.slice(0, 42)}...` : prompt, output: entry.detail })),
    alerts: data.recommendation.fraud_alert ? [{ txId: "risk", severity: "high", title: "Fraud risk detected", message: data.recommendation.fraud_alert, action: "Freeze the payment instrument and confirm the merchant." }] : [],
    recommendations: [
      { title: "Daily budget", description: data.recommendation.weekly_insight, priority: data.summary.high_risk ? "high" : "medium", amount: formatCurrency(data.recommendation.daily_budget, currency) },
      { title: "Savings plan", description: data.recommendation.savings_plan, priority: data.summary.savings_gap > 0 ? "high" : "low", amount: formatCurrency(data.summary.savings_projection, currency) },
      ...(data.recommendation.action_steps || []).slice(0, 2).map((step, index) => ({ title: `Action ${index + 1}`, description: step, priority: index === 0 ? "medium" : "low", amount: "" }))
    ],
    summaryCards: buildSummaryCards(data, currency),
    expenseBreakdown: buildExpenseBreakdown(data.parsed_transactions || [], currency),
    method: data.guardrails.analysis_method,
    methodCopy: data.guardrails.llm_used ? "Deterministic ledger analysis with LLM wording only." : "Fully deterministic rule-based analysis.",
    confirmOptions: []
  };
}

async function fetchJson(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, options);
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.detail || "Backend unavailable");
  }
  return response.json();
}

function ExpensePie({ items }) {
  const [hoveredId, setHoveredId] = useState(null);
  const total = items.reduce((sum, item) => sum + item.amount, 0);
  const palette = ["#7ecb8c", "#70c5e8", "#e8b870", "#e87070", "#9aa38f"];
  let cursor = 0;
  const segments = items.map((item, index) => {
    const ratio = total ? item.amount / total : 0;
    const angle = ratio * 360;
    const start = cursor;
    cursor += angle;
    const midAngle = start + angle / 2;
    const offset = hoveredId === item.id ? 8 : 0;
    const offsetPoint = polarToCartesian(70, 70, offset, midAngle);
    return {
      ...item,
      angle,
      start,
      end: cursor,
      midAngle,
      color: palette[index % palette.length],
      path: describeArc(70, 70, 54, start, cursor),
      offsetX: offsetPoint.x - 70,
      offsetY: offsetPoint.y - 70
    };
  });
  const activeSegment = segments.find((segment) => segment.id === hoveredId) || segments[0] || null;

  return (
    <div className="chart-shell">
      <svg className="pie-chart" viewBox="0 0 140 140" role="img" aria-label="Expense pie chart">
        {segments.map((segment) => (
          <path
            key={segment.id}
            d={segment.path}
            fill={segment.color}
            className={`pie-slice ${hoveredId === segment.id ? "is-active" : ""}`}
            style={{ transform: `translate(${segment.offsetX}px, ${segment.offsetY}px)` }}
            onMouseEnter={() => setHoveredId(segment.id)}
            onMouseLeave={() => setHoveredId(null)}
          />
        ))}
        <circle className="pie-core" cx="70" cy="70" r="27" />
        {activeSegment ? (
          <>
            <text className="pie-core-value" x="70" y="65" textAnchor="middle">{formatCurrency(activeSegment.amount, activeSegment.currency)}</text>
            <text className="pie-core-label" x="70" y="81" textAnchor="middle">{sentenceCase(activeSegment.category)}</text>
          </>
        ) : null}
      </svg>
    </div>
  );
}

export default function AgentApp() {
  const [scenarios, setScenarios] = useState([]);
  const [selectedScenarioId, setSelectedScenarioId] = useState("");
  const [mode, setMode] = useState("wellness");
  const [activeTwistId, setActiveTwistId] = useState(null);
  const [manualTransactions, setManualTransactions] = useState([]);
  const [entryForm, setEntryForm] = useState({ entry_type: "credit", amount: "", note: "" });
  const [editingEntryId, setEditingEntryId] = useState(null);
  const [goal, setGoal] = useState(EMPTY_SCENARIO.goal);
  const [agentOutput, setAgentOutput] = useState(buildFallbackResponse(EMPTY_SCENARIO));
  const [chatMessages, setChatMessages] = useState([]);
  const [expanded, setExpanded] = useState({});
  const [chartOpen, setChartOpen] = useState({});
  const [runHistory, setRunHistory] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [scenarioTransitioning, setScenarioTransitioning] = useState(false);
  const chatEndRef = useRef(null);
  const recognitionRef = useRef(null);

  const persona = useMemo(() => scenarios.find((scenario) => scenario.id === selectedScenarioId) ?? scenarios[0] ?? EMPTY_SCENARIO, [scenarios, selectedScenarioId]);
  const activeTwist = useMemo(() => liveTwists.find((item) => item.id === activeTwistId) || null, [activeTwistId]);

  useEffect(() => {
    let cancelled = false;
    async function loadScenarios() {
      try {
        const data = await fetchJson("/scenarios");
        if (cancelled) return;
        const mapped = data.map(mapScenario);
        setScenarios(mapped);
        setSelectedScenarioId((current) => current || mapped[0]?.id || "");
        if (mapped[0]) {
          setGoal(mapped[0].goal);
          setAgentOutput(buildFallbackResponse(mapped[0]));
        }
      } catch {
        if (!cancelled) {
          setScenarios([]);
          setSelectedScenarioId("");
          setAgentOutput(buildFallbackResponse(EMPTY_SCENARIO));
        }
      }
    }
    loadScenarios();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!persona.id || persona.id === "loading") {
      return undefined;
    }
    let cancelled = false;
    async function loadScenario() {
      setLoading(true);
      setGoal(persona.goal);
      setChatMessages([]);
      setExpanded({});
      setActiveTwistId(null);
      setEntryForm({ entry_type: "credit", amount: "", note: "" });
      setEditingEntryId(null);
      try {
        const [transactions, runs, analysis] = await Promise.all([
          fetchJson(`/scenarios/${persona.id}/transactions`),
          fetchJson(`/scenarios/${persona.id}/runs`),
          fetchJson("/analyze", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ scenario_id: persona.id, goal: persona.goal, user_query: "Give me a scenario overview.", raw_messages: [], persist_run: false })
          })
        ]);
        if (cancelled) return;
        setManualTransactions(transactions);
        setRunHistory(mapRunHistory(runs.recent_runs));
        setAgentOutput(analysis);
      } catch {
        if (!cancelled) {
          setManualTransactions([]);
          setRunHistory([]);
          setAgentOutput(buildFallbackResponse(persona));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadScenario();
    return () => {
      cancelled = true;
    };
  }, [persona]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, loading]);

  useEffect(() => {
    if (!selectedScenarioId) {
      return undefined;
    }
    setScenarioTransitioning(true);
    const timeoutId = window.setTimeout(() => setScenarioTransitioning(false), 720);
    return () => window.clearTimeout(timeoutId);
  }, [selectedScenarioId]);

  useEffect(() => () => {
    window.speechSynthesis?.cancel();
    recognitionRef.current?.stop?.();
  }, []);

  const currentCurrency = agentOutput.currency || persona.currency;
  const goalDetails = extractGoalDetails(goal, currentCurrency);
  const parsedTransactions = agentOutput.parsed_transactions || [];
  const totalIncome = agentOutput.summary.total_income || 0;
  const totalExpenses = agentOutput.summary.total_expenses || 0;
  const netIncome = totalIncome - totalExpenses;
  const savePercent = Math.min(Math.round((agentOutput.summary.savings_projection / Math.max(goalDetails.amount, 1)) * 100), 100);
  const latestHistory = runHistory[0];
  const twistLabel = activeTwist?.label || null;
  const effectiveFeedCount = parsedTransactions.length + (activeTwist ? 1 : 0);

  async function refreshAnalysis(nextGoal = goal) {
    const data = await fetchJson("/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scenario_id: persona.id, goal: nextGoal, user_query: "Refresh the current ledger view.", raw_messages: activeTwist ? [buildTwistMessage(activeTwist, persona.currency)] : [], persist_run: false })
    });
    setAgentOutput(data);
    setManualTransactions(data.manual_transactions || []);
  }

  function resetEntryForm() {
    setEntryForm({ entry_type: "credit", amount: "", note: "" });
    setEditingEntryId(null);
  }

  async function upsertManualEntry() {
    const amount = Number(entryForm.amount);
    if (!Number.isFinite(amount) || amount <= 0 || loading) return;
    setLoading(true);
    try {
      const payload = { entry_type: entryForm.entry_type, amount, currency: persona.currency, note: entryForm.note.trim() };
      if (editingEntryId) {
        await fetchJson(`/scenarios/${persona.id}/transactions/${editingEntryId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      } else {
        await fetchJson(`/scenarios/${persona.id}/transactions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      }
      await refreshAnalysis(goal);
      const runs = await fetchJson(`/scenarios/${persona.id}/runs`);
      setRunHistory(mapRunHistory(runs.recent_runs));
      resetEntryForm();
    } finally {
      setLoading(false);
    }
  }

  function startEditEntry(entry) {
    setEditingEntryId(entry.id);
    setEntryForm({ entry_type: entry.entry_type, amount: String(entry.amount), note: entry.note });
  }

  async function removeEntry(entryId) {
    if (loading) return;
    setLoading(true);
    try {
      await fetchJson(`/scenarios/${persona.id}/transactions/${entryId}`, { method: "DELETE" });
      await refreshAnalysis(goal);
      const runs = await fetchJson(`/scenarios/${persona.id}/runs`);
      setRunHistory(mapRunHistory(runs.recent_runs));
      if (editingEntryId === entryId) resetEntryForm();
    } finally {
      setLoading(false);
    }
  }

  async function send(promptText) {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;
    setChatMessages((current) => [...current, { id: `${Date.now()}-user`, role: "user", content: trimmed }]);
    setInput("");
    setLoading(true);
    try {
      const data = await fetchJson("/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario_id: persona.id, goal, user_query: trimmed, raw_messages: activeTwist ? [buildTwistMessage(activeTwist, persona.currency)] : [], persist_run: true })
      });
      setAgentOutput(data);
      setManualTransactions(data.manual_transactions || []);
      setRunHistory(mapRunHistory(data.memory?.recent_runs || []));
      const assistantMessage = buildAgentMessage(data, trimmed, data.currency || persona.currency);
      setChatMessages((current) => [...current, assistantMessage]);
      setExpanded((current) => ({ ...current, [assistantMessage.id]: false }));
    } catch {
      setAgentOutput(buildFallbackResponse(persona));
      setChatMessages((current) => [...current, { id: `${Date.now()}-fallback`, role: "assistant", response: "Connection issue. The backend is unavailable, so Pulse is showing fallback guidance only.", reasoning: [], alerts: [], recommendations: [], method: "offline", methodCopy: "No backend analysis was available." }]);
    } finally {
      setLoading(false);
    }
  }

  function toggleSpeak(message) {
    if (!window.speechSynthesis) return;
    if (window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(message.response);
    utterance.rate = 1;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
  }

  function toggleListening() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-SG";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognition.onresult = (event) => {
      const transcript = [...event.results].map((result) => result[0]?.transcript || "").join(" ").trim();
      setInput(transcript);
    };
    recognitionRef.current = recognition;
    recognition.start();
  }

  return (
    <div className={`pulse-app ${loading ? "is-busy" : ""} ${scenarioTransitioning ? "is-switching" : ""}`}>
      <header className="pulse-topbar">
        <div className="pulse-wordmark">Pulse<em>.</em>ai</div>
        <div className="topbar-mission">Adaptive finance for gig workers</div>
        <div className="pulse-topbar-status"><div className="pulse-dot" />agent online</div>
      </header>

      <aside className="pulse-sidebar">
        <div>
          <div className="panel-label">Scenario</div>
          <div className="panel-card">
            <select className="scenario-select" value={selectedScenarioId} onChange={(event) => setSelectedScenarioId(event.target.value)} disabled={!scenarios.length}>
              {scenarios.map((scenario) => (
                <option key={scenario.id} value={scenario.id}>
                  {scenario.name} · {scenario.role}
                </option>
              ))}
            </select>
            <div className="scenario-summary">
              <div className="story-card-top">
                <div className="story-avatar">{initials(persona.name)}</div>
                <div><div className="story-name">{persona.name}</div><div className="story-role">{persona.role} · {persona.city}</div></div>
              </div>
              <div className="story-hook">{persona.storyHook}</div>
              <div className="story-tags">{persona.tags.slice(0, 2).map((tag) => <span key={tag} className="story-tag">{tag}</span>)}</div>
            </div>
          </div>
        </div>

        <div className="panel-card panel-card-strong">
          <div className="persona-row">
            <div className="persona-avatar">{initials(persona.name)}</div>
            <div><div className="persona-name">{persona.name}</div><div className="persona-sub">{persona.role} · {persona.city}</div></div>
          </div>
          <div className="stat-grid">
            <div className="stat-cell"><div className="stat-label">Earnings</div><AnimatedCurrency value={totalIncome} currency={currentCurrency} className="stat-value green" /></div>
            <div className="stat-cell"><div className="stat-label">Net income</div><AnimatedCurrency value={netIncome} currency={currentCurrency} className={`stat-value ${netIncome >= 0 ? "green" : "red"}`} /></div>
            <div className="stat-cell"><div className="stat-label">Expenses</div><AnimatedCurrency value={totalExpenses} currency={currentCurrency} className="stat-value" /></div>
            <div className="stat-cell"><div className="stat-label">Cash on hand</div><AnimatedCurrency value={agentOutput.cash_on_hand} currency={currentCurrency} className={`stat-value ${agentOutput.cash_on_hand >= 0 ? "green" : "red"}`} /></div>
          </div>
        </div>

        <div>
          <div className="panel-label">Goal trajectory</div>
          <div className="panel-card">
            <div className="goal-title">"{goal}"</div>
            <div className="goal-bar-track"><div className="goal-bar-fill" style={{ width: `${Math.max(savePercent, 6)}%` }} /></div>
            <div className="goal-meta"><span><AnimatedCurrency value={agentOutput.summary.savings_projection} currency={currentCurrency} /></span><span>{savePercent}% · {formatCurrency(goalDetails.amount, currentCurrency)} target</span></div>
          </div>
        </div>

        <div>
          <div className="panel-label">Manual ledger</div>
          <div className="panel-card">
            <div className="manual-grid">
              <select className="manual-input" value={entryForm.entry_type} onChange={(event) => setEntryForm((current) => ({ ...current, entry_type: event.target.value }))}>
                <option value="credit">Cash in</option>
                <option value="debit">Expense</option>
              </select>
              <input className="manual-input" type="number" min="0" step="0.01" placeholder={`Amount ${persona.currency}`} value={entryForm.amount} onChange={(event) => setEntryForm((current) => ({ ...current, amount: event.target.value }))} />
            </div>
            <input className="manual-input" type="text" placeholder={entryForm.entry_type === "credit" ? "cash on hand, bonus, side income..." : "fuel, groceries, manual payment..."} value={entryForm.note} onChange={(event) => setEntryForm((current) => ({ ...current, note: event.target.value }))} />
            <div className="manual-actions">
              <button className="manual-btn" onClick={upsertManualEntry}>{editingEntryId ? "Update entry" : "Add entry"}</button>
              <button className="manual-btn manual-btn-ghost" onClick={resetEntryForm} disabled={!editingEntryId && !entryForm.amount && !entryForm.note}>Clear</button>
            </div>
            <div className="manual-hint">Entries are persisted per scenario in SQLite and reused on refresh.</div>
            <div className="manual-hint">Active feed: {effectiveFeedCount} line items</div>
            {manualTransactions.length ? (
              <div className="manual-list">
                {manualTransactions.map((entry, index) => (
                  <div key={entry.id} className="manual-row" style={{ "--stagger": index }}>
                    <div className="manual-copy">
                      <div className="manual-title">{entry.entry_type === "credit" ? "Cash in" : "Expense"} · {formatCurrency(entry.amount, entry.currency, 2)}</div>
                      <div className="manual-sub">{entry.note || (entry.entry_type === "credit" ? "cash on hand" : "manual expense")}</div>
                    </div>
                    <div className="manual-row-actions">
                      <button className="manual-link manual-link-icon" onClick={() => startEditEntry(entry)} type="button" title="Edit entry" aria-label="Edit entry">
                        <EditIcon />
                      </button>
                      <button className="manual-link manual-link-danger manual-link-icon" onClick={() => removeEntry(entry.id)} type="button" title="Delete entry" aria-label="Delete entry">
                        <DeleteIcon />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : <div className="manual-empty">No manual entries yet.</div>}
          </div>
        </div>

        <div>
          <div className="panel-label">Transaction stream</div>
          <div className="txn-list">
            {parsedTransactions.map((tx, index) => {
              const category = tx.type === "credit" ? "credit" : tx.category || "other";
              const risk = tx.suspicious ? 0.92 : 0.18;
              return (
                <div key={`${tx.raw}-${index}`} className={`txn-row ${tx.suspicious ? "flagged" : ""}`} style={{ "--stagger": index }}>
                  <div className="txn-icon" style={{ background: txIconBg(category, tx.suspicious) }}>{txIcon(category)}</div>
                  <div className="txn-body">
                    <div className="txn-merchant">{tx.source || tx.category || "Transaction"}</div>
                    <div className="txn-meta">{tx.type} · {tx.origin} · {tx.raw}</div>
                  </div>
                  <div className="txn-amount" style={{ color: tx.type === "credit" ? "var(--green)" : tx.suspicious ? "var(--red)" : "var(--muted)" }}>
                    {tx.type === "credit" ? "+" : "-"}{formatCurrency(tx.amount, tx.currency, 2).replace(/[^\d.,\sA-Za-z?]/g, "")}
                  </div>
                  {risk >= 0.55 ? <div className={`risk-badge ${risk >= 0.7 ? "risk-high" : "risk-med"}`}>{risk >= 0.7 ? "HIGH" : "MED"}</div> : null}
                </div>
              );
            })}
          </div>
        </div>
      </aside>

      <main className="pulse-main">
        <div className="mode-bar">
          <button className={`mode-btn ${mode === "wellness" ? "is-wellness" : ""}`} onClick={() => setMode("wellness")}><span className="mode-dot" style={{ background: mode === "wellness" ? "var(--green)" : "var(--dim)" }} />Wellness Coach</button>
          <button className={`mode-btn ${mode === "fraud" ? "is-fraud" : ""}`} onClick={() => setMode("fraud")}><span className="mode-dot" style={{ background: mode === "fraud" ? "var(--red)" : "var(--dim)" }} />Fraud Shield</button>
          {twistLabel ? <div className="pulse-topbar-status" style={{ marginLeft: "auto" }}>twist: {twistLabel}</div> : null}
        </div>

        <div className="twist-bar">
          <span className="twist-label">Inject scenario</span>
          {liveTwists.map((twist) => (
            <button key={twist.id} className={`twist-chip ${activeTwistId === twist.id ? "is-active" : ""}`} onClick={() => setActiveTwistId((current) => (current === twist.id ? null : twist.id))}>{twist.label}</button>
          ))}
        </div>

        <div className="chat-area">
          {chatMessages.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">{mode === "wellness" ? "O" : "[]"}</div>
              <div className="empty-title">{mode === "wellness" ? "Wellness Coach" : "Fraud Shield"}</div>
              <div className="empty-sub">{mode === "wellness" ? `Analyzing ${persona.name.split(" ")[0]}'s income patterns, goal pressure, and expense mix.` : `Monitoring ${persona.name.split(" ")[0]}'s transactions for anomalies and recovery actions.`}</div>
              <div className="prompt-chips">{PROMPTS[mode].map((prompt, index) => <button key={prompt} className="prompt-chip" style={{ "--stagger": index }} onClick={() => send(prompt)}>{prompt}</button>)}</div>
            </div>
          ) : null}

          {chatMessages.map((message) => (
            <div key={message.id} className={`message-row message-row-${message.role}`}>
              {message.role === "user" ? <div className="msg-user">{message.content}</div> : (
                <div className="msg-agent">
                  <div className="agent-label">Pulse - {message.method}</div>
                  {message.summaryCards?.length ? (
                    <div className="response-metrics">
                      {message.summaryCards.map((card) => (
                        <div key={`${message.id}-${card.label}`} className={`response-metric tone-${card.tone}`}>
                          <div className="response-metric-label">{card.label}</div>
                          <div className="response-metric-value">{card.value}</div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  <div className="msg-bubble">{message.response}</div>
                  <div className="response-toolbar">
                    <div className="manual-hint">{message.methodCopy}</div>
                    <div className="response-actions">
                      <button className="response-action response-action-icon" onClick={() => toggleSpeak(message)} type="button" title="Speak response" aria-label="Speak response">
                        <SpeakIcon />
                      </button>
                      {message.expenseBreakdown?.length ? (
                        <button
                          className="response-action response-action-icon"
                          onClick={() => setChartOpen((current) => ({ ...current, [message.id]: !current[message.id] }))}
                          type="button"
                          title={chartOpen[message.id] ? "Hide pie chart" : "Show pie chart"}
                          aria-label={chartOpen[message.id] ? "Hide pie chart" : "Show pie chart"}
                          aria-pressed={Boolean(chartOpen[message.id])}
                        >
                          <PieChartIcon />
                        </button>
                      ) : null}
                    </div>
                  </div>
                  {chartOpen[message.id] && message.expenseBreakdown?.length ? (
                    <div className="chart-panel">
                      <ExpensePie items={message.expenseBreakdown} />
                    </div>
                  ) : null}
                  {message.reasoning?.length ? (
                    <>
                      <button className="reasoning-toggle" onClick={() => setExpanded((current) => ({ ...current, [message.id]: !current[message.id] }))}><span>{expanded[message.id] ? "v" : ">"}</span>reasoning log · {message.reasoning.length} steps</button>
                      {expanded[message.id] ? <div className="reasoning-panel">{message.reasoning.map((step) => <div key={`${message.id}-${step.step}`} className="reasoning-step"><div className="step-num">{step.step}</div><div><div className="step-tool">{step.tool}({step.input})</div><div className="step-output">{step.output}</div></div></div>)}</div> : null}
                    </>
                  ) : null}
                  {message.alerts?.map((alert, index) => <div key={`${message.id}-${alert.txId}`} className={`alert-card alert-${alert.severity}`} style={{ "--stagger": index }}><div className="alert-title" style={{ color: alert.severity === "high" ? "var(--red)" : "var(--amber)" }}>{alert.title}</div><div className="alert-msg" style={{ color: alert.severity === "high" ? "var(--red)" : "var(--amber)" }}>{alert.message}</div><div className="alert-action" style={{ color: alert.severity === "high" ? "var(--red)" : "var(--amber)" }}>Next: {alert.action}</div></div>)}
                  {message.recommendations?.map((recommendation, index) => <div key={`${message.id}-${index}`} className="rec-card" style={{ "--stagger": index }}><div className="rec-header"><div className="rec-title">{recommendation.title}</div>{recommendation.amount ? <div className="rec-amount">{recommendation.amount}</div> : null}</div><div className="rec-desc">{recommendation.description}</div><div className="manual-hint">{agentOutput.guardrails.llm_used ? "Structured facts with model wording" : "Structured facts only"}</div><span className={`priority-pill pri-${recommendation.priority}`}>{recommendation.priority}</span></div>)}
                </div>
              )}
            </div>
          ))}

          {loading ? <div className="message-row message-row-assistant"><div className="msg-agent"><div className="agent-label">Pulse - analysis</div><div className="msg-bubble"><div className="thinking-row"><div className="thinking-dot" /><div className="thinking-dot" /><div className="thinking-dot" /><span style={{ fontFamily: "var(--mono)", fontSize: "11px", color: "var(--dim)", marginLeft: "8px" }}>analyzing...</span></div></div></div></div> : null}
          <div ref={chatEndRef} />
        </div>

        <div className="input-zone">
          <div className="input-row">
            <textarea
              className="msg-input"
              rows={1}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  send(input);
                }
              }}
              placeholder={mode === "wellness" ? `Ask about savings, or type add 500 ${persona.currency.toLowerCase()} cash...` : "Ask about flagged transactions or fraud recovery..."}
            />
            <button
              className={`voice-btn ${listening ? "is-listening" : ""}`}
              onClick={toggleListening}
              type="button"
              title={listening ? "Stop listening" : "Start voice input"}
              aria-pressed={listening}
              aria-label={listening ? "Stop listening" : "Start voice input"}
            >
              <svg className="voice-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 15a3 3 0 0 0 3-3V7a3 3 0 1 0-6 0v5a3 3 0 0 0 3 3Z" />
                <path d="M18 11.5a1 1 0 1 0-2 0 4 4 0 1 1-8 0 1 1 0 1 0-2 0 6 6 0 0 0 5 5.91V20H9.5a1 1 0 1 0 0 2h5a1 1 0 1 0 0-2H13v-2.59a6 6 0 0 0 5-5.91Z" />
              </svg>
            </button>
            <button className="send-btn" onClick={() => send(input)} disabled={loading || !input.trim()}>Send</button>
          </div>
          {twistLabel ? <div className="twist-hint">Scenario active: {twistLabel}</div> : null}
        </div>
      </main>

      <aside className="pulse-history">
        <div className="history-header">Run history</div>
        {runHistory.length === 0 ? <div className="history-empty">No runs yet. Send a message to begin.</div> : runHistory.map((run, index) => (
          <div key={run.id} className={`history-entry ${index === 0 ? "is-active" : ""}`} style={{ "--stagger": index }}>
            <div className="history-route"><span className={`route-pill route-${run.route}`}>{run.route}</span><span className="history-time">{new Date(run.time).toLocaleString()}</span></div>
            <div className="history-goal">{run.goal}</div>
            <div className="history-deltas"><span className={`delta-item ${run.savings_delta.startsWith("+") ? "delta-up" : "delta-down"}`}>savings {run.savings_delta}</span><span className={`delta-item ${run.net_delta.startsWith("+") ? "delta-up" : "delta-down"}`}>net {run.net_delta}</span></div>
            <div className="momentum-track"><div className="momentum-fill" style={{ width: `${run.momentum}%`, background: run.momentum > 60 ? "var(--green2)" : run.momentum > 35 ? "var(--amber)" : "var(--red)" }} /></div>
          </div>
        ))}

        <div className="history-header">Memory hint</div>
        <div className="history-entry">
          <div className="history-goal">{agentOutput.memory.trend_hint}</div>
          <div className="history-deltas"><span className="history-time">{agentOutput.memory.runs_available} stored runs</span>{latestHistory ? <span className="history-time">latest route: {latestHistory.route}</span> : null}</div>
        </div>
      </aside>
    </div>
  );
}


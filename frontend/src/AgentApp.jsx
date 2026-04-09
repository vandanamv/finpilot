import { useEffect, useMemo, useState } from "react";
import { demoScenarios, liveTwists } from "./demoData";

const fallbackResponse = {
  parsed_transactions: [],
  summary: {
    total_income: 0,
    total_expenses: 0,
    burn_rate: 0,
    savings_projection: 0,
    savings_gap: 0,
    income_variability: 0,
    high_risk: false
  },
  recommendation: {
    one_line_pitch:
      "An AI agent that understands your income patterns, predicts risks, and actively guides you to financial stability - not just tracks your money.",
    coach_summary: "The agent will generate a concise coaching summary after analysis.",
    coach_summary_source: "deterministic",
    daily_budget: 0,
    weekly_insight: "Connect the FastAPI backend to generate live coaching.",
    savings_plan: "Target emergency savings first, then expand toward your 30-day goal.",
    fraud_alert: null,
    action_steps: []
  },
  reasoning_log: [],
  memory: {
    recent_runs: [],
    runs_available: 0,
    trend_hint: "No prior runs yet. This is the baseline analysis."
  },
  guardrails: {
    confidence_score: 0.58,
    confidence_label: "Medium",
    rule_based_inputs: ["transaction parsing", "expense categorization"],
    advisory_only: true,
    human_review_required: false,
    guardrail_notes: ["Fallback mode is active."]
  }
};

function currency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(value || 0);
}

export default function AgentApp() {
  const [selectedScenarioId, setSelectedScenarioId] = useState(demoScenarios[0].id);
  const selectedScenario = useMemo(
    () => demoScenarios.find((scenario) => scenario.id === selectedScenarioId) ?? demoScenarios[0],
    [selectedScenarioId]
  );
  const [messages, setMessages] = useState(selectedScenario.messages.join("\n"));
  const [goal, setGoal] = useState(selectedScenario.goal);
  const [agentOutput, setAgentOutput] = useState(fallbackResponse);
  const [previousOutput, setPreviousOutput] = useState(null);
  const [runHistory, setRunHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [lastTwist, setLastTwist] = useState("");
  const [agentStatus, setAgentStatus] = useState("Waiting for the next run.");

  useEffect(() => {
    setMessages(selectedScenario.messages.join("\n"));
    setGoal(selectedScenario.goal);
    setLastTwist("");
    setPreviousOutput(null);
    setAgentStatus(`Scenario loaded: ${selectedScenario.name}. Ready to analyze.`);
  }, [selectedScenario]);

  function pushRunHistory(result, metadata = {}) {
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      scenario: selectedScenario.name,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      savingsProjection: result.summary.savings_projection,
      dailyBudget: result.recommendation.daily_budget,
      hasFraud: Boolean(result.recommendation.fraud_alert),
      eventCount: result.parsed_transactions.length,
      reason: metadata.reason || "Manual run"
    };
    setRunHistory((current) => [entry, ...current].slice(0, 6));
  }

  async function runAgent(options = {}) {
    const nextMessages = options.messages ?? messages;
    const nextGoal = options.goal ?? goal;
    const reason = options.reason ?? "Manual run";

    setLoading(true);
    setError("");
    setAgentStatus("Parsing raw notifications...");

    try {
      const statusTimers = [
        setTimeout(() => setAgentStatus("Classifying expenses and income patterns..."), 350),
        setTimeout(() => setAgentStatus("Checking fraud risk and savings goal pressure..."), 750),
        setTimeout(() => setAgentStatus("Generating coaching plan and reasoning log..."), 1150)
      ];

      const response = await fetch("http://127.0.0.1:8000/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          goal: nextGoal,
          raw_messages: nextMessages.split("\n").map((line) => line.trim()).filter(Boolean)
        })
      });

      if (!response.ok) {
        throw new Error("Backend unavailable");
      }

      const data = await response.json();
      setPreviousOutput(agentOutput);
      setAgentOutput(data);
      pushRunHistory(data, { reason });
      setAgentStatus("Analysis complete. Recommendations updated.");
      statusTimers.forEach(clearTimeout);
    } catch {
      setError("Backend not running yet. Showing a fallback shape so the frontend stays demoable.");
      setPreviousOutput(agentOutput);
      setAgentOutput(fallbackResponse);
      pushRunHistory(fallbackResponse, { reason: `${reason} (fallback)` });
      setAgentStatus("Backend unavailable. Fallback demo mode is active.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    runAgent({ reason: "Scenario load" });
  }, [selectedScenarioId]);

  const {
    summary,
    recommendation,
    reasoning_log: reasoningLog,
    parsed_transactions: parsedTransactions,
    memory,
    guardrails
  } = agentOutput;
  const goalAmount = parseGoalAmount(goal);
  const progressPercent = Math.min((summary.savings_projection / Math.max(goalAmount, 1)) * 100, 100);
  const categoryTotals = parsedTransactions.reduce((accumulator, transaction) => {
    if (transaction.type === "debit") {
      const key = transaction.category || "other";
      accumulator[key] = (accumulator[key] || 0) + transaction.amount;
    }
    return accumulator;
  }, {});
  const categoryEntries = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1]);
  const incomeTransactions = parsedTransactions.filter((item) => item.type === "credit");
  const savingsDelta = previousOutput ? summary.savings_projection - previousOutput.summary.savings_projection : 0;
  const budgetDelta = previousOutput ? recommendation.daily_budget - previousOutput.recommendation.daily_budget : 0;
  const fraudStateChanged = previousOutput
    ? Boolean(recommendation.fraud_alert) !== Boolean(previousOutput.recommendation.fraud_alert)
    : false;

  function applyTwist(message, label) {
    const nextMessages = `${messages}\n${message}`;
    setMessages(nextMessages);
    setLastTwist(label);
    setAgentStatus(`Twist added: ${label}. Auto-rerunning agent...`);
    runAgent({ messages: nextMessages, goal, reason: `Twist: ${label}` });
  }

  return (
    <div className="min-h-screen px-4 py-6 md:px-8">
      <div className="mx-auto flex max-w-[1480px] flex-col gap-6">
        <section className={`dashboard-surface overflow-hidden rounded-[36px] p-6 md:p-8 ${loading ? "ring-1 ring-emerald-300/30" : ""}`}>
          <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-full border border-white/10 bg-white/6 px-4 py-2 text-[11px] font-extrabold uppercase tracking-[0.22em] text-emerald-100">
                  Pulse command center
                </span>
                <span className={`rounded-full px-4 py-2 text-[11px] font-extrabold uppercase tracking-[0.22em] ${recommendation.fraud_alert ? "border border-rose-300/20 bg-rose-300/10 text-rose-100" : "border border-emerald-300/20 bg-emerald-300/10 text-emerald-100"}`}>
                  {recommendation.fraud_alert ? "Fraud recovery route" : "Coaching route"}
                </span>
              </div>

              <p className="mt-6 text-xs font-extrabold uppercase tracking-[0.32em] text-emerald-200/75">Live agent state</p>
              <h1 className="mt-3 max-w-4xl font-display text-4xl tracking-[-0.07em] text-white md:text-6xl">
                {loading ? "The agent is actively reasoning through the latest financial signal." : "A modern decision cockpit for financial wellness demos."}
              </h1>
              <p className="mt-4 max-w-3xl text-sm leading-8 text-slate-300 md:text-base">{agentStatus}</p>

              <div className="mt-6 grid gap-4 md:grid-cols-[1fr_0.9fr]">
                <div className="rounded-[28px] border border-white/10 bg-white/6 p-5">
                  <p className="text-xs font-extrabold uppercase tracking-[0.24em] text-emerald-200/75">Scenario spotlight</p>
                  <h2 className="mt-3 font-display text-3xl tracking-[-0.05em] text-white">{selectedScenario.name}</h2>
                  <p className="mt-2 text-sm text-slate-400">
                    {selectedScenario.role} | {selectedScenario.city}
                  </p>
                  <p className="mt-4 text-sm leading-7 text-slate-300">{selectedScenario.storyHook}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {selectedScenario.tags.map((tag) => (
                      <span key={tag} className="rounded-full border border-white/10 bg-black/10 px-3 py-1 text-xs font-semibold text-slate-200">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="rounded-[28px] border border-emerald-300/20 bg-[linear-gradient(135deg,rgba(14,74,59,0.92),rgba(7,21,18,0.92))] p-5">
                  <p className="text-xs font-extrabold uppercase tracking-[0.24em] text-emerald-200/75">Goal pressure</p>
                  <div className="mt-4 flex items-end justify-between gap-4">
                    <div>
                      <p className="font-display text-5xl tracking-[-0.08em] text-white">{Math.round(progressPercent)}%</p>
                      <p className="mt-1 text-sm text-slate-300">Progress toward target</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Goal</p>
                      <p className="mt-2 text-xl font-bold text-white">{currency(goalAmount)}</p>
                    </div>
                  </div>
                  <div className="mt-5 h-3 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full bg-[linear-gradient(90deg,#18c58b_0%,#f2c35a_100%)] transition-all duration-700" style={{ width: `${Math.max(progressPercent, 4)}%` }} />
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    <MiniStat label="Burn rate" value={currency(summary.burn_rate)} />
                    <MiniStat label="Gap" value={currency(summary.savings_gap)} />
                    <MiniStat label="Variability" value={currency(summary.income_variability)} />
                  </div>
                </div>
              </div>
            </div>

            <div className="grid gap-4">
              <div className="rounded-[28px] border border-white/10 bg-white/6 p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-[0.24em] text-emerald-200/75">Run state</p>
                    <p className="mt-2 text-lg font-semibold text-white">{loading ? "Reasoning live" : "Standing by"}</p>
                  </div>
                  <span className={`h-3.5 w-3.5 rounded-full ${loading ? "animate-pulse bg-emerald-300" : "bg-emerald-500"}`} />
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <BannerStat label="Events parsed" value={String(parsedTransactions.length)} />
                  <BannerStat label="Savings projection" value={currency(summary.savings_projection)} />
                  <BannerStat label="Fraud route" value={recommendation.fraud_alert ? "Active" : "Off"} />
                  <BannerStat label="Last twist" value={lastTwist || "None"} />
                </div>
              </div>

              <div className="rounded-[28px] border border-white/10 bg-white/6 p-5">
                <p className="text-xs font-extrabold uppercase tracking-[0.24em] text-emerald-200/75">Latest change</p>
                <p className="mt-3 text-lg font-semibold text-white">{lastTwist || "No twist applied yet"}</p>
                <p className="mt-2 text-sm leading-7 text-slate-300">
                  {fraudStateChanged ? "Fraud state changed after the last run." : "Inject a twist to trigger a visible route or budget change."}
                </p>
                <div className="mt-4 grid gap-3">
                  <DeltaRow label="Savings projection" delta={savingsDelta} positiveGood />
                  <DeltaRow label="Daily budget" delta={budgetDelta} positiveGood={false} />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          <DeltaRow label="Savings projection" delta={savingsDelta} positiveGood />
          <DeltaRow label="Daily budget" delta={budgetDelta} positiveGood={false} />
          <div className="dashboard-surface rounded-[28px] p-5">
            <p className="text-xs font-extrabold uppercase tracking-[0.24em] text-emerald-200/75">Latest Change</p>
            <p className="mt-3 text-sm font-semibold text-white">
              {lastTwist || "No twist applied yet"}
            </p>
            <p className="mt-2 text-sm text-slate-300">
              {fraudStateChanged ? "Fraud state changed after the last run." : "Use a twist button to force a visible change."}
            </p>
          </div>
        </section>

        <section className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
          <div className="space-y-5 xl:sticky xl:top-6 xl:self-start">
            <section className="dashboard-surface rounded-[32px] p-6">
              <div className="mb-5 flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-[0.26em] text-emerald-200/75">Demo Personas</p>
                  <h2 className="font-display text-3xl tracking-[-0.05em] text-white">Choose a live scenario</h2>
                </div>
                <span className="rounded-full border border-white/10 bg-white/6 px-4 py-2 text-xs font-bold uppercase tracking-[0.22em] text-slate-200">Dynamic</span>
              </div>

              <div className="grid gap-3">
                {demoScenarios.map((scenario) => (
                  <button
                    key={scenario.id}
                    onClick={() => setSelectedScenarioId(scenario.id)}
                    className={`rounded-[26px] border p-4 text-left transition ${
                      scenario.id === selectedScenarioId
                        ? "border-emerald-300/30 bg-emerald-300/12 shadow-[0_18px_40px_rgba(16,185,129,0.12)]"
                        : "border-white/10 bg-white/6 hover:border-white/20 hover:bg-white/10"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-display text-2xl tracking-[-0.05em] text-white">{scenario.name}</p>
                        <p className="mt-1 text-sm text-slate-400">{scenario.role} - {scenario.city}</p>
                      </div>
                      <span className="rounded-full bg-black/20 px-3 py-1 text-xs font-bold text-slate-200">{scenario.messages.length} events</span>
                    </div>
                    <p className="mt-3 text-sm leading-6 text-slate-200">{scenario.objective}</p>
                    <p className="mt-2 text-sm leading-6 text-slate-400">{scenario.storyHook}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {scenario.tags.map((tag) => (
                        <span key={tag} className="rounded-full border border-white/10 bg-black/10 px-3 py-1 text-xs font-semibold text-slate-300">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </button>
                ))}
              </div>
            </section>

            <section className="dashboard-surface rounded-[32px] p-6">
              <div className="mb-5 flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-[0.26em] text-emerald-200/75">Mission Control</p>
                  <h2 className="font-display text-3xl tracking-[-0.05em] text-white">From raw notifications to coaching</h2>
                </div>
                <span className="rounded-full border border-white/10 bg-white/6 px-4 py-2 text-xs font-bold uppercase tracking-[0.22em] text-slate-200">Input</span>
              </div>

              <label className="mb-4 block">
                <span className="mb-2 block text-sm font-bold text-slate-200">Mock SMS / email feed</span>
                <textarea
                  value={messages}
                  onChange={(event) => setMessages(event.target.value)}
                  className="ui-textarea h-56"
                />
              </label>

              <label className="mb-4 block">
                <span className="mb-2 block text-sm font-bold text-slate-200">Goal-based behavior</span>
                <textarea
                  value={goal}
                  onChange={(event) => setGoal(event.target.value)}
                  className="ui-textarea h-28"
                />
              </label>

              <div className="mb-4 flex flex-wrap gap-2">
                {selectedScenario.goalPresets.map((preset) => (
                  <button
                    key={preset}
                    onClick={() => setGoal(preset)}
                    className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${
                      goal === preset
                        ? "border-emerald-300/30 bg-emerald-300/12 text-emerald-100"
                        : "border-white/10 bg-white/6 text-slate-200 hover:border-white/20 hover:bg-white/10"
                    }`}
                  >
                    {preset.length > 42 ? `${preset.slice(0, 42)}...` : preset}
                  </button>
                ))}
              </div>

              <div className="mb-5 flex flex-wrap gap-2">
                {liveTwists.map((twist) => (
                  <button
                    key={twist.id}
                    onClick={() => applyTwist(twist.message, twist.label)}
                    className="rounded-full border border-white/10 bg-white/6 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-emerald-300/30 hover:bg-emerald-300/10"
                  >
                    {twist.label}
                  </button>
                ))}
              </div>

              <button
                onClick={() => runAgent({ reason: "Manual run" })}
                disabled={loading}
                className="w-full rounded-full bg-[linear-gradient(90deg,#13a36e_0%,#1bd29c_40%,#f1b84b_100%)] px-5 py-4 text-sm font-extrabold text-slate-950 transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {loading ? "Running agent..." : "Run financial agent"}
              </button>

              {lastTwist ? (
                <p className="mt-3 rounded-2xl border border-amber-300/20 bg-amber-300/10 px-4 py-3 text-sm font-medium text-amber-100">
                  Live twist applied: {lastTwist}. The agent reruns automatically so you can show adaptation instantly.
                </p>
              ) : null}

              {error ? (
                <p className="mt-3 rounded-2xl border border-rose-300/20 bg-rose-300/10 px-4 py-3 text-sm font-medium text-rose-100">{error}</p>
              ) : null}
            </section>
          </div>

          <div className="grid gap-5">
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard label="Total income" value={currency(summary.total_income)} note="Parsed from credits" />
              <MetricCard label="Total expenses" value={currency(summary.total_expenses)} note="Classified debits" />
              <MetricCard label="Daily budget" value={currency(recommendation.daily_budget)} note="Adaptive recommendation" highlight />
              <MetricCard label="Savings projection" value={currency(summary.savings_projection)} note="Adjusted toward goal" />
            </section>

            <section className="grid gap-5 xl:grid-cols-[1.05fr_0.95fr]">
              <Card title="Coach summary">
                <div className="rounded-[24px] bg-slate-900 p-5 text-white">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-bold uppercase tracking-[0.26em] text-emerald-300">Generated summary</p>
                    <span className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-slate-200">
                      {recommendation.coach_summary_source === "openrouter" ? "OpenRouter summary" : "Fallback summary"}
                    </span>
                  </div>
                  <p className="mt-3 text-base leading-8 text-white/92">{recommendation.coach_summary}</p>
                  <div className="mt-4 rounded-2xl bg-white/8 px-4 py-3 text-sm text-slate-300">
                    Memory signal: {memory.trend_hint}
                  </div>
                  {recommendation.coach_summary_model ? (
                    <div className="mt-3 rounded-2xl bg-white/8 px-4 py-3 text-sm text-slate-300">
                      Model: {recommendation.coach_summary_model}
                    </div>
                  ) : null}
                </div>
              </Card>

              <Card title="Confidence and guardrails">
                <div className="grid gap-3">
                  <div className="rounded-2xl border border-white/10 bg-white/6 px-4 py-3">
                    <p className="text-xs font-extrabold uppercase tracking-[0.22em] text-emerald-200/75">Confidence</p>
                    <p className="mt-2 text-lg font-bold text-white">
                      {guardrails.confidence_label} ({Math.round((guardrails.confidence_score || 0) * 100)}%)
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/6 px-4 py-3 text-sm text-slate-200">
                    Advisory only: {guardrails.advisory_only ? "Yes" : "No"}
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/6 px-4 py-3 text-sm text-slate-200">
                    Human review required: {guardrails.human_review_required ? "Yes" : "No"}
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/6 px-4 py-3">
                    <p className="text-sm font-bold text-white">Rule-based inputs</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {guardrails.rule_based_inputs?.map((item) => (
                        <span key={item} className="rounded-full border border-white/10 bg-black/10 px-3 py-1 text-xs font-semibold text-slate-300">
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </Card>
            </section>

            <section className="grid gap-5 xl:grid-cols-[1.05fr_0.95fr]">
              <Card title="Agent activity">
                <div className="rounded-[24px] bg-slate-900 p-5 text-white">
                  <p className="text-xs font-bold uppercase tracking-[0.26em] text-emerald-300">Live status</p>
                  <p className="mt-3 text-lg font-semibold">{agentStatus}</p>
                  <div className="mt-5 space-y-3 text-sm text-slate-300">
                    <div className="rounded-2xl bg-white/8 px-4 py-3">Parser to structured transaction feed</div>
                    <div className="rounded-2xl bg-white/8 px-4 py-3">Analyzer to burn rate, variability, savings projection</div>
                    <div className="rounded-2xl bg-white/8 px-4 py-3">Fraud node to suspicious merchant and amount checks</div>
                    <div className="rounded-2xl bg-white/8 px-4 py-3">Coach node to daily budget, savings plan, and action steps</div>
                  </div>
                </div>
              </Card>

              <Card title="What changed">
                <div className="grid gap-3">
                  <DeltaRow label="Savings projection" delta={savingsDelta} positiveGood />
                  <DeltaRow label="Daily budget" delta={budgetDelta} positiveGood={false} />
                  <div className="rounded-2xl border border-white/10 bg-white/6 px-4 py-3 text-sm text-slate-200">
                    Fraud state: {fraudStateChanged ? "changed since last run" : "no major change from previous run"}
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/6 px-4 py-3 text-sm text-slate-200">
                    Last twist: {lastTwist || "No twist applied yet"}
                  </div>
                </div>
              </Card>
            </section>

            <Card title="Run history">
              <div className="space-y-3">
                {runHistory.length ? runHistory.map((entry) => (
                  <div key={entry.id} className="rounded-2xl border border-white/10 bg-white/6 px-4 py-3 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-bold text-white">{entry.scenario}</p>
                      <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">{entry.timestamp}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
                      <span className="rounded-full bg-black/10 px-3 py-1 text-slate-300">{entry.reason}</span>
                      <span className="rounded-full bg-black/10 px-3 py-1 text-slate-300">{entry.eventCount} events</span>
                      <span className={`rounded-full px-3 py-1 ${entry.hasFraud ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"}`}>
                        {entry.hasFraud ? "Fraud route" : "Coaching route"}
                      </span>
                    </div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <div className="rounded-2xl bg-black/10 px-3 py-2 text-slate-200">Savings: {currency(entry.savingsProjection)}</div>
                      <div className="rounded-2xl bg-black/10 px-3 py-2 text-slate-200">Budget: {currency(entry.dailyBudget)}</div>
                    </div>
                  </div>
                )) : (
                  <p className="text-sm text-slate-400">No runs yet. Start a scenario to build the timeline.</p>
                )}
              </div>
            </Card>

            <Card title="SQLite memory">
              <div className="space-y-3">
                <div className="rounded-2xl border border-white/10 bg-white/6 px-4 py-3 text-sm text-slate-200">
                  Stored runs available: {memory.runs_available}
                </div>
                {memory.recent_runs?.slice(0, 3).map((entry, index) => (
                  <div key={`${entry.created_at}-${index}`} className="rounded-2xl border border-white/10 bg-white/6 px-4 py-3 text-sm">
                    <p className="font-bold text-white">{entry.created_at}</p>
                    <p className="mt-1 text-slate-200">Goal: {entry.goal}</p>
                    <p className="mt-1 text-slate-400">
                      Savings {currency(entry.savings_projection)} · Budget {currency(entry.daily_budget)} · {entry.fraud_flag ? "Fraud route" : "Coaching route"}
                    </p>
                  </div>
                ))}
              </div>
            </Card>

            <section className="dashboard-surface rounded-[32px] p-6">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-[0.26em] text-emerald-200/75">Live Goal Tracker</p>
                  <h2 className="font-display text-3xl tracking-[-0.05em] text-white">Progress toward target</h2>
                </div>
                <span className={`rounded-full px-4 py-2 text-xs font-bold uppercase tracking-[0.22em] ${summary.high_risk ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"}`}>
                  {summary.high_risk ? "At Risk" : "On Watch"}
                </span>
              </div>

              <div className="rounded-[28px] bg-slate-900 p-5 text-white">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.26em] text-emerald-300">Savings progress</p>
                    <p className="mt-2 font-display text-5xl tracking-[-0.06em]">{Math.round(progressPercent)}%</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-slate-300">Goal</p>
                    <p className="text-xl font-bold">{currency(goalAmount)}</p>
                  </div>
                </div>
                <div className="mt-5 h-4 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-gradient-to-r from-emerald-300 to-yellow-300 transition-all duration-500" style={{ width: `${Math.max(progressPercent, 4)}%` }} />
                </div>
                <div className="mt-4 grid gap-3 md:grid-cols-3">
                  <MiniStat label="Burn rate" value={currency(summary.burn_rate)} />
                  <MiniStat label="Savings gap" value={currency(summary.savings_gap)} />
                  <MiniStat label="Income variability" value={currency(summary.income_variability)} />
                </div>
              </div>
            </section>

            <section className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
              <Card title="Coaching + risk response">
                <div className="grid gap-4 xl:grid-cols-2">
                  <InfoBox title="Coach summary" text={recommendation.coach_summary} />
                  <InfoBox title="Weekly insight" text={recommendation.weekly_insight} />
                  <InfoBox title="Savings plan" text={recommendation.savings_plan} />
                  <InfoBox title="Fraud alert" text={recommendation.fraud_alert || "No unusual merchant or amount spike detected in this run."} />
                  <div className="rounded-[24px] border border-white/10 bg-white/6 p-4">
                    <p className="text-sm font-bold text-white">Action steps</p>
                    <ul className="mt-3 space-y-3 text-sm text-slate-200">
                      {recommendation.action_steps?.map((step) => (
                        <li key={step} className="rounded-2xl border border-white/10 bg-black/10 px-4 py-3">{step}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </Card>

              <Card title="Expense mix">
                <div className="space-y-3">
                  {categoryEntries.length ? categoryEntries.map(([category, amount]) => {
                    const share = summary.total_expenses ? (amount / summary.total_expenses) * 100 : 0;
                    return (
                      <div key={category}>
                        <div className="mb-1 flex justify-between text-sm font-semibold text-slate-200">
                          <span className="capitalize">{category}</span>
                          <span>{currency(amount)}</span>
                        </div>
                        <div className="h-3 overflow-hidden rounded-full bg-white/10">
                          <div className="h-full rounded-full bg-gradient-to-r from-brand to-emerald-300" style={{ width: `${Math.max(share, 6)}%` }} />
                        </div>
                      </div>
                    );
                  }) : <p className="text-sm text-slate-400">Run the backend to populate categorized spend.</p>}
                </div>
              </Card>
            </section>
          </div>
        </section>

      </div>
    </div>
  );
}

function MetricCard({ label, value, note, highlight = false }) {
  return (
    <article className={`rounded-[28px] border p-5 backdrop-blur-xl ${highlight ? "border-emerald-300/20 bg-[linear-gradient(135deg,rgba(19,163,110,0.22),rgba(255,255,255,0.06))]" : "border-white/10 bg-white/6"}`}>
      <p className="text-xs font-extrabold uppercase tracking-[0.24em] text-emerald-200/75">{label}</p>
      <p className="mt-3 font-display text-4xl tracking-[-0.06em] text-white">{value}</p>
      <p className="mt-2 text-sm text-slate-400">{note}</p>
    </article>
  );
}

function BannerStat({ label, value }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-black/10 px-4 py-3">
      <p className="text-xs font-bold uppercase tracking-[0.22em] text-slate-400">{label}</p>
      <p className="mt-2 text-lg font-bold text-white">{value}</p>
    </div>
  );
}

function MiniStat({ label, value }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/8 p-3">
      <p className="text-xs font-bold uppercase tracking-[0.22em] text-emerald-200/75">{label}</p>
      <p className="mt-2 text-lg font-bold text-white">{value}</p>
    </div>
  );
}

function InfoBox({ title, text }) {
  return (
    <div className="rounded-[24px] border border-white/10 bg-white/6 p-4">
      <p className="text-sm font-bold text-white">{title}</p>
      <p className="mt-3 text-sm leading-7 text-slate-200">{text}</p>
    </div>
  );
}

function Card({ title, children }) {
  return (
    <article className="dashboard-surface rounded-[32px] p-6">
      <h3 className="font-display text-2xl tracking-[-0.05em] text-white">{title}</h3>
      <div className="mt-4">{children}</div>
    </article>
  );
}

function parseGoalAmount(goal) {
  const match = goal.match(/(?:rs\.?\s*|₹)([\d,]+)/i);
  return match ? Number(match[1].replace(/,/g, "")) : 10000;
}

function DeltaRow({ label, delta, positiveGood = true }) {
  const isPositive = delta >= 0;
  const good = positiveGood ? isPositive : !isPositive;
  return (
    <div className={`rounded-2xl border px-4 py-3 text-sm font-semibold ${good ? "border-emerald-300/20 bg-emerald-300/10 text-emerald-100" : "border-rose-300/20 bg-rose-300/10 text-rose-100"}`}>
      {label}: {delta === 0 ? "No change" : `${delta > 0 ? "+" : "-"}${currency(Math.abs(delta))}`}
    </div>
  );
}

export const demoScenarios = [
  {
    id: "rider-growth",
    name: "Arjun the Rider",
    role: "Delivery rider",
    city: "Bengaluru",
    objective: "Stabilize weekly spending while building a savings habit.",
    storyHook: "Great for showing how the agent balances volatile income with everyday transport costs.",
    goal: "Save Rs 10,000 in 30 days without missing fuel or rent payments.",
    goalPresets: [
      "Save Rs 10,000 in 30 days without missing fuel or rent payments.",
      "Cut fuel-heavy spending and build an emergency buffer in 21 days.",
      "Stay cashflow-positive this month while saving for bike servicing."
    ],
    tags: ["High fuel spend", "Moderate volatility", "Savings-focused"],
    messages: [
      "Rs 500 credited from Uber",
      "Rs 120 spent on fuel",
      "Rs 250 spent on food delivery",
      "Rs 800 credited from Grab rides",
      "Rs 95 spent on tea and snacks",
      "Rs 400 spent on vehicle maintenance",
      "Rs 650 credited from Gojek",
      "Rs 180 spent on fuel",
      "Rs 300 spent on groceries",
      "Rs 1,200 credited from weekend incentives"
    ]
  },
  {
    id: "single-parent",
    name: "Meera the Driver",
    role: "Ride-hailing driver",
    city: "Hyderabad",
    objective: "Protect family cashflow before school fees are due.",
    storyHook: "Strong story for financial inclusion because the goal is family stability, not just optimizing spend.",
    goal: "Save Rs 15,000 in 45 days and avoid late bill payments.",
    goalPresets: [
      "Save Rs 15,000 in 45 days and avoid late bill payments.",
      "Protect school-fee cashflow and reduce non-essential spending this month.",
      "Avoid borrowing next month while preserving medicine and grocery budgets."
    ],
    tags: ["School fees", "Family expenses", "Cashflow pressure"],
    messages: [
      "Rs 1,800 credited from airport trips",
      "Rs 450 spent on fuel",
      "Rs 1,200 spent on school supplies",
      "Rs 1,100 credited from Grab rides",
      "Rs 350 spent on groceries",
      "Rs 220 spent on food delivery",
      "Rs 950 credited from weekend incentives",
      "Rs 400 spent on fuel",
      "Rs 1,500 spent on rent",
      "Rs 275 spent on medicines"
    ]
  },
  {
    id: "fraud-alert",
    name: "Rahul the Courier",
    role: "Express courier",
    city: "Mumbai",
    objective: "Track a suspicious payment while staying on goal.",
    storyHook: "Best scenario to demo both fraud mitigation and financial coaching in one flow.",
    goal: "Save Rs 8,000 in 30 days and monitor suspicious merchant activity.",
    goalPresets: [
      "Save Rs 8,000 in 30 days and monitor suspicious merchant activity.",
      "Freeze risky spending patterns and rebuild savings after a suspicious payment.",
      "Protect wallet safety while maintaining minimum weekly take-home cash."
    ],
    tags: ["Fraud risk", "Mixed income", "Tight margin"],
    messages: [
      "Rs 700 credited from courier deliveries",
      "Rs 190 spent on fuel",
      "Rs 300 spent on groceries",
      "Rs 850 credited from same-day deliveries",
      "Rs 6,400 spent on unknown overseas merchant",
      "Rs 260 spent on food delivery",
      "Rs 900 credited from weekend incentives",
      "Rs 180 spent on fuel",
      "Rs 500 spent on mobile recharge",
      "Rs 650 credited from platform bonus"
    ]
  }
];

export const liveTwists = [
  {
    id: "bonus-credit",
    label: "Add bonus payout",
    message: "Rs 1,500 credited from rain-day incentive"
  },
  {
    id: "fuel-spike",
    label: "Add fuel spike",
    message: "Rs 520 spent on fuel"
  },
  {
    id: "fraud-event",
    label: "Inject suspicious transaction",
    message: "Rs 7,500 spent on unknown overseas merchant"
  }
];

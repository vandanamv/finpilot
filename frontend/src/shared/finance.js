const MONEY_REGEX = /(?:(sgd|s\$)\s*)?([\d,]+(?:\.\d+)?)/i;

const CURRENCY_META = {
  SGD: { locale: "en-SG", symbol: "SGD" }
};

export function extractCurrencyAndAmount(text, fallbackCurrency = "SGD") {
  const match = text?.match(MONEY_REGEX);
  if (!match) {
    return { amount: 0, currency: fallbackCurrency };
  }

  const rawCurrency = (match[1] || "").toLowerCase();
  const currency = rawCurrency ? "SGD" : fallbackCurrency;

  return {
    amount: Number(match[2].replace(/,/g, "")) || 0,
    currency
  };
}

export function extractGoalDetails(goal, fallbackCurrency = "SGD") {
  const { amount, currency } = extractCurrencyAndAmount(goal, fallbackCurrency);
  return {
    amount: amount || 1500,
    currency
  };
}

export function formatCurrency(value, currency = "SGD", maximumFractionDigits = 0) {
  const meta = CURRENCY_META[currency] || CURRENCY_META.SGD;
  return new Intl.NumberFormat(meta.locale, {
    style: "currency",
    currency,
    maximumFractionDigits
  }).format(value || 0);
}

export function formatCompactCurrency(value, currency = "SGD") {
  const meta = CURRENCY_META[currency] || CURRENCY_META.SGD;
  const amount = Math.abs(value || 0).toFixed(2);
  return `${value >= 0 ? "+" : "-"}${meta.symbol} ${amount}`;
}

export function buildTwistMessage(twist, currency) {
  return twist?.messages?.[currency] || "";
}
